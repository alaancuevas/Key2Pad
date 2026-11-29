#include "keyboard_interceptor.h"

#include <chrono>
#include <cwctype>

namespace key2pad {

namespace {

std::wstring ToLowerW(const std::wstring& s) {
    std::wstring out;
    out.reserve(s.size());
    for (wchar_t c : s) out.push_back(static_cast<wchar_t>(towlower(c)));
    return out;
}

}  // namespace

KeyboardInterceptor* KeyboardInterceptor::instance_ = nullptr;

KeyboardInterceptor::~KeyboardInterceptor() {
    Stop();
}

void KeyboardInterceptor::SetSelectedKeyboard(const std::wstring& groupId) {
    std::unique_lock lock(selectedDeviceMutex_);
    selectedDevicePath_ = ToLowerW(groupId);
}

void KeyboardInterceptor::SetSuppressedKeys(const std::vector<uint16_t>& keys) {
    std::unique_lock lock(suppressedKeysMutex_);
    suppressedKeys_.clear();
    suppressedKeys_.insert(keys.begin(), keys.end());
}

bool KeyboardInterceptor::IsKeySuppressed(uint16_t vkCode) const {
    std::shared_lock lock(suppressedKeysMutex_);
    return suppressedKeys_.count(vkCode) > 0;
}

bool KeyboardInterceptor::Start(KeyEventCallback callback) {
    if (running_.load(std::memory_order_acquire)) return false;
    if (!callback) return false;

    instance_ = this;
    callback_ = std::move(callback);
    initFailed_.store(false, std::memory_order_release);

    hookThread_ = std::thread([this]() { HookThreadProc(); });

    std::unique_lock<std::mutex> lk(startMutex_);
    startCv_.wait_for(lk, std::chrono::seconds(2), [this] {
        return running_.load(std::memory_order_acquire) ||
               initFailed_.load(std::memory_order_acquire);
    });

    if (!running_.load(std::memory_order_acquire)) {
        initFailed_.store(true, std::memory_order_release);
        if (hookThread_.joinable()) hookThread_.join();
        instance_ = nullptr;
        callback_ = nullptr;
        return false;
    }
    return true;
}

void KeyboardInterceptor::Stop() {
    if (!running_.load(std::memory_order_acquire)) {
        if (hookThread_.joinable()) hookThread_.join();
        return;
    }

    running_.store(false, std::memory_order_release);

    if (hookThreadId_ != 0) {
        PostThreadMessageW(hookThreadId_, WM_QUIT, 0, 0);
    }

    if (hookThread_.joinable()) {
        hookThread_.join();
    }

    hookThreadId_ = 0;
    instance_ = nullptr;
    callback_ = nullptr;
}

LRESULT CALLBACK KeyboardInterceptor::LowLevelKeyboardProc(int nCode, WPARAM wParam, LPARAM lParam) {
    KeyboardInterceptor* self = instance_;
    if (nCode != HC_ACTION || self == nullptr || !self->running_.load(std::memory_order_acquire)) {
        return CallNextHookEx(nullptr, nCode, wParam, lParam);
    }

    const KBDLLHOOKSTRUCT* kb = reinterpret_cast<const KBDLLHOOKSTRUCT*>(lParam);
    if (kb == nullptr) {
        return CallNextHookEx(nullptr, nCode, wParam, lParam);
    }

    if (kb->flags & LLKHF_INJECTED) {
        return CallNextHookEx(nullptr, nCode, wParam, lParam);
    }

    const uint16_t vkCode = static_cast<uint16_t>(kb->vkCode);
    const uint16_t scanCode = static_cast<uint16_t>(kb->scanCode);
    const bool isExtended = (kb->flags & LLKHF_EXTENDED) != 0;
    const bool isDown = (wParam == WM_KEYDOWN) || (wParam == WM_SYSKEYDOWN);
    const bool isKeyUp = (wParam == WM_KEYUP) || (wParam == WM_SYSKEYUP);

    if (!isDown && !isKeyUp) {
        return CallNextHookEx(nullptr, nCode, wParam, lParam);
    }

    const uint16_t hotkey = self->hotkeyVk_.load(std::memory_order_acquire);
    const bool isHotkey = (vkCode == hotkey);
    const bool wasPaused = self->paused_.load(std::memory_order_acquire);

    KeyEvent event{
        vkCode,
        scanCode,
        isDown,
        isExtended,
        kb->time
    };

    if (self->callback_) {
        self->callback_(event);
    }

    // The pause hotkey (F12 by default) must reach the OS so the keyboard can always be recovered.
    // While paused, every key passes through to Windows.
    if (isHotkey || wasPaused) {
        return CallNextHookEx(nullptr, nCode, wParam, lParam);
    }

    // While running, swallow every physical key so Windows and non-RawInput games see nothing.
    return 1;
}

void KeyboardInterceptor::HookThreadProc() {
    hookThreadId_ = GetCurrentThreadId();

    HINSTANCE hInst = GetModuleHandleW(nullptr);
    hHook_ = SetWindowsHookExW(WH_KEYBOARD_LL, &KeyboardInterceptor::LowLevelKeyboardProc, hInst, 0);

    if (!hHook_) {
        initFailed_.store(true, std::memory_order_release);
        {
            std::lock_guard<std::mutex> lk(startMutex_);
        }
        startCv_.notify_all();
        return;
    }

    running_.store(true, std::memory_order_release);
    {
        std::lock_guard<std::mutex> lk(startMutex_);
    }
    startCv_.notify_all();

    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        if (!running_.load(std::memory_order_acquire)) break;
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    if (hHook_) {
        UnhookWindowsHookEx(hHook_);
        hHook_ = nullptr;
    }
}

} // namespace key2pad
