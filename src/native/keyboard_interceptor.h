#pragma once

#include <windows.h>
#include <atomic>
#include <condition_variable>
#include <functional>
#include <mutex>
#include <shared_mutex>
#include <string>
#include <thread>
#include <unordered_set>
#include <vector>

namespace key2pad {

struct KeyEvent {
    uint16_t vkCode;
    uint16_t scanCode;
    bool isDown;
    bool isExtended;
    DWORD timestamp;
};

using KeyEventCallback = std::function<void(const KeyEvent&)>;

class KeyboardInterceptor {
public:
    KeyboardInterceptor() = default;
    ~KeyboardInterceptor();

    KeyboardInterceptor(const KeyboardInterceptor&) = delete;
    KeyboardInterceptor& operator=(const KeyboardInterceptor&) = delete;

    bool Start(KeyEventCallback callback);
    void Stop();
    bool IsRunning() const { return running_.load(std::memory_order_acquire); }

    void SetSuppressedKeys(const std::vector<uint16_t>& keys);
    bool IsKeySuppressed(uint16_t vkCode) const;

    void SetPaused(bool paused) { paused_.store(paused, std::memory_order_release); }
    bool IsPaused() const { return paused_.load(std::memory_order_acquire); }

    void SetSelectedKeyboard(const std::wstring& path);
    void SetHotkeyPassthrough(uint16_t vkCode) { hotkeyVk_.store(vkCode, std::memory_order_release); }
    uint16_t GetHotkey() const { return hotkeyVk_.load(std::memory_order_acquire); }

private:
    static LRESULT CALLBACK LowLevelKeyboardProc(int nCode, WPARAM wParam, LPARAM lParam);
    void HookThreadProc();

    std::thread hookThread_;
    DWORD hookThreadId_ = 0;
    HHOOK hHook_ = nullptr;

    std::atomic<bool> running_{false};
    std::atomic<bool> paused_{false};
    std::atomic<bool> initFailed_{false};

    std::mutex startMutex_;
    std::condition_variable startCv_;

    mutable std::shared_mutex suppressedKeysMutex_;
    std::unordered_set<uint16_t> suppressedKeys_;

    mutable std::shared_mutex selectedDeviceMutex_;
    std::wstring selectedDevicePath_;

    std::atomic<uint16_t> hotkeyVk_{VK_F12};

    KeyEventCallback callback_;
    static KeyboardInterceptor* instance_;
};

} // namespace key2pad
