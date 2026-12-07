#include <napi.h>
#include <cmath>
#include "keyboard_interceptor.h"
#include "keyboard_enumerator.h"
#include "latency_tracker.h"
#include "ramp_timer_win.h"
#include "state_pump.h"
#include "translator_engine.h"
#include "virtual_controller.h"

namespace key2pad {

// Global instances (one per process)
static KeyboardInterceptor g_interceptor;
static TranslatorEngine g_translator;
static VirtualController g_controller;
static LatencyTracker g_latencyTracker;
static Napi::ThreadSafeFunction g_tsfn;
static std::atomic<bool> g_tsfnReady{false};
static std::atomic<bool> g_paused{false};
// Whether the pause key is down. Only the hook thread touches it, except StartPipeline before the hook exists.
static bool g_pauseKeyHeld = false;
// Every report to the virtual controller goes through g_pump (state_pump.h has the send rule).
// Declared after g_translator and g_controller so it is destroyed, and its thread joined, first.
static RampTimer g_rampTimer;
static StatePump<VirtualController, TranslatorEngine, RampTimer> g_pump(g_controller, g_translator, g_rampTimer);

// Heap payload passed from the keyboard hook thread to the V8 thread through the ThreadSafeFunction.
struct JsKeyEventPayload {
    uint16_t vkCode;
    uint16_t scanCode;
    bool isDown;
    bool isExtended;
    uint32_t timestamp;
    bool pausedState;
    bool isPauseToggle;
};

static void DispatchJsKeyEvent(Napi::Env env, Napi::Function jsCallback, std::unique_ptr<JsKeyEventPayload> payload) {
    if (env != nullptr && jsCallback != nullptr && payload != nullptr) {
        // The unique_ptr frees the payload when this function returns.
        Napi::Object obj = Napi::Object::New(env);
        obj.Set("vkCode", Napi::Number::New(env, payload->vkCode));
        obj.Set("scanCode", Napi::Number::New(env, payload->scanCode));
        obj.Set("isDown", Napi::Boolean::New(env, payload->isDown));
        obj.Set("isExtended", Napi::Boolean::New(env, payload->isExtended));
        obj.Set("timestamp", Napi::Number::New(env, payload->timestamp));
        obj.Set("paused", Napi::Boolean::New(env, payload->pausedState));
        obj.Set("isPauseToggle", Napi::Boolean::New(env, payload->isPauseToggle));
        jsCallback.Call({obj});
    }
}

static inline void PostKeyEventToJs(const KeyEvent& ev, bool pausedState, bool isPauseToggle) {
    if (!g_tsfnReady.load(std::memory_order_acquire)) return;
    auto payload = std::make_unique<JsKeyEventPayload>(JsKeyEventPayload{
        ev.vkCode, ev.scanCode, ev.isDown, ev.isExtended,
        static_cast<uint32_t>(ev.timestamp), pausedState, isPauseToggle
    });
    JsKeyEventPayload* raw = payload.release();
    napi_status status = g_tsfn.NonBlockingCall(raw, [](Napi::Env env, Napi::Function jsCallback, JsKeyEventPayload* raw_payload) {
        std::unique_ptr<JsKeyEventPayload> safe_payload(raw_payload);
        DispatchJsKeyEvent(env, jsCallback, std::move(safe_payload));
    });
    if (status != napi_ok) {
        // A rejected call (queue full or closing) never runs the callback, so free the payload here.
        delete raw;
    }
}

// loadMapping({ buttons: [{ vk, button }], leftTriggerKey, rightTriggerKey, leftTriggerRampMs, rightTriggerRampMs,
//   leftTriggerSettings, rightTriggerSettings,
//   leftStick: { up, down, left, right, deadzone, sensitivity, rampMs, releaseMs }, rightStick: { ... } })
// releaseMs reads like rampMs; the 100 ms floor for a release is the validator's, not checked here.
// Ramp time in ms; a missing, non-finite or out-of-range value means no ramp. The main process
// already validates 0-5000.
static double ReadRampMs(const Napi::Object& obj, const char* name) {
    if (!obj.Has(name) || !obj.Get(name).IsNumber()) return 0.0;
    const double ms = obj.Get(name).As<Napi::Number>().DoubleValue();
    return (ms > 0.0 && ms <= 5000.0) ? ms : 0.0;
}

// A finite number in [min, max], else the fallback. Read as a double, never as float32, so the
// native ramp and the live test in the editor stay identical.
static double ReadNumberIn(const Napi::Object& obj, const char* name, double min, double max, double fallback) {
    if (!obj.Has(name) || !obj.Get(name).IsNumber()) return fallback;
    const double v = obj.Get(name).As<Napi::Number>().DoubleValue();
    return (std::isfinite(v) && v >= min && v <= max) ? v : fallback;
}

// leftTriggerSettings / rightTriggerSettings: { releaseMs, maxValue, startValue, levelKey, levelValue }.
// Anything missing or out of range gets the settings from before 2.2 (instant release, full press).
static TriggerSettings ReadTriggerSettings(const Napi::Object& mapping, const char* name) {
    TriggerSettings settings{};
    if (!mapping.Has(name) || !mapping.Get(name).IsObject()) return settings;
    const Napi::Object t = mapping.Get(name).As<Napi::Object>();
    settings.releaseMs = ReadRampMs(t, "releaseMs");
    settings.maxValue = ReadNumberIn(t, "maxValue", 0.5, 1.0, 1.0);
    settings.startValue = ReadNumberIn(t, "startValue", 0.0, 0.3, 0.0);
    settings.levelKey = static_cast<uint16_t>(ReadNumberIn(t, "levelKey", 1.0, 254.0, 0.0));
    settings.levelValue = ReadNumberIn(t, "levelValue", 0.2, 1.0, settings.maxValue);
    return settings;
}

Napi::Value LoadMapping(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (info.Length() < 1 || !info[0].IsObject()) {
        Napi::TypeError::New(env, "Expected mapping object").ThrowAsJavaScriptException();
        return env.Undefined();
    }

    Napi::Object mapping = info[0].As<Napi::Object>();

    // A key held while the mapping changes would never release its old button: start from a
    // neutral gamepad, as entering pause does.
    g_pump.ResetAndZero();

    if (mapping.Has("buttons") && mapping.Get("buttons").IsArray()) {
        Napi::Array buttons = mapping.Get("buttons").As<Napi::Array>();
        ButtonBindings bindings{};

        for (uint32_t i = 0; i < buttons.Length(); i++) {
            Napi::Object btn = buttons.Get(i).As<Napi::Object>();
            uint16_t vk = static_cast<uint16_t>(btn.Get("vk").As<Napi::Number>().Uint32Value());
            uint16_t gp = static_cast<uint16_t>(btn.Get("button").As<Napi::Number>().Uint32Value());
            bindings.keyToButton[vk] = static_cast<GamepadButton>(gp);
        }

        if (mapping.Has("leftTriggerKey")) {
            bindings.leftTriggerKey = static_cast<uint16_t>(
                mapping.Get("leftTriggerKey").As<Napi::Number>().Uint32Value());
        }
        if (mapping.Has("rightTriggerKey")) {
            bindings.rightTriggerKey = static_cast<uint16_t>(
                mapping.Get("rightTriggerKey").As<Napi::Number>().Uint32Value());
        }
        bindings.leftTriggerRampMs = ReadRampMs(mapping, "leftTriggerRampMs");
        bindings.rightTriggerRampMs = ReadRampMs(mapping, "rightTriggerRampMs");
        bindings.leftTriggerSettings = ReadTriggerSettings(mapping, "leftTriggerSettings");
        bindings.rightTriggerSettings = ReadTriggerSettings(mapping, "rightTriggerSettings");

        g_translator.SetButtonBindings(bindings);
    }

    auto readStick = [&](const char* name) -> StickMapping {
        StickMapping stick{};
        if (mapping.Has(name) && mapping.Get(name).IsObject()) {
            Napi::Object s = mapping.Get(name).As<Napi::Object>();
            stick.up    = static_cast<uint16_t>(s.Get("up").As<Napi::Number>().Uint32Value());
            stick.down  = static_cast<uint16_t>(s.Get("down").As<Napi::Number>().Uint32Value());
            stick.left  = static_cast<uint16_t>(s.Get("left").As<Napi::Number>().Uint32Value());
            stick.right = static_cast<uint16_t>(s.Get("right").As<Napi::Number>().Uint32Value());
            if (s.Has("deadzone"))
                stick.deadzone = s.Get("deadzone").As<Napi::Number>().FloatValue();
            if (s.Has("sensitivity"))
                stick.sensitivity = s.Get("sensitivity").As<Napi::Number>().FloatValue();
            stick.rampMs = ReadRampMs(s, "rampMs");
            stick.releaseMs = ReadRampMs(s, "releaseMs");
        }
        return stick;
    };

    g_translator.SetLeftStickMapping(readStick("leftStick"));
    g_translator.SetRightStickMapping(readStick("rightStick"));

    return Napi::Boolean::New(env, true);
}

Napi::Value StartPipeline(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (g_interceptor.IsRunning()) {
        return Napi::Boolean::New(env, false);
    }

    if (!g_controller.Connect()) {
        char errBuf[64];
        snprintf(errBuf, sizeof(errBuf), "Failed to connect virtual controller. VIGEM_ERROR: 0x%08X", static_cast<unsigned int>(g_controller.GetLastError()));
        Napi::Error::New(env, errBuf).ThrowAsJavaScriptException();
        return Napi::Boolean::New(env, false);
    }

    g_paused = false;
    g_pauseKeyHeld = false;

    bool started = g_interceptor.Start([](const KeyEvent& event) {
        // The pause key never reaches the translator. A held key repeats key-downs, so only the
        // first one toggles; the key-up just releases it.
        if (event.vkCode == g_interceptor.GetHotkey()) {
            if (!event.isDown) {
                g_pauseKeyHeld = false;
                return;
            }
            if (g_pauseKeyHeld) return;
            g_pauseKeyHeld = true;

            bool wasPaused = g_paused.load();
            g_paused = !wasPaused;
            g_interceptor.SetPaused(!wasPaused);

            if (!wasPaused) {
                // Entering pause: zero out the gamepad state
                g_pump.ResetAndZero();
            }

            PostKeyEventToJs(event, !wasPaused, true);
            return;
        }

        // Skip translation when paused (but still surface event to JS for UI/logging)
        if (g_paused.load()) {
            PostKeyEventToJs(event, true, false);
            return;
        }

        g_latencyTracker.RecordStart();
        g_translator.ProcessKey(event);
        g_pump.Send();
        g_latencyTracker.RecordEnd();

        // Async dispatch to V8: never blocks the hook thread.
        PostKeyEventToJs(event, false, false);
    });

    if (started) g_pump.Start();
    return Napi::Boolean::New(env, started);
}

// Order matters: stop the hook (no more Send), join the ramp thread, send the neutral state, and
// only then disconnect, so nothing reaches ViGEm after it is freed.
static void ShutDownPipeline() {
    g_interceptor.Stop();
    g_pump.Stop();
    g_pump.ResetAndZero();
    g_controller.Disconnect();
}

Napi::Value StopPipeline(const Napi::CallbackInfo& info) {
    ShutDownPipeline();
    if (g_tsfnReady.exchange(false, std::memory_order_acq_rel)) {
        g_tsfn.Release();
        g_tsfn = Napi::ThreadSafeFunction();
    }
    return info.Env().Undefined();
}

// Register the JS callback. The hook thread queues events through a ThreadSafeFunction; the callback runs on the JS thread.
// setEventCallback(fn): fn receives { vkCode, scanCode, isDown, isExtended, timestamp, paused, isPauseToggle }.
Napi::Value SetEventCallback(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 1 || !info[0].IsFunction()) {
        if (g_tsfnReady.exchange(false, std::memory_order_acq_rel)) {
            g_tsfn.Release();
            g_tsfn = Napi::ThreadSafeFunction();
        }
        return env.Undefined();
    }
    if (g_tsfnReady.exchange(false, std::memory_order_acq_rel)) {
        g_tsfn.Release();
        g_tsfn = Napi::ThreadSafeFunction();
    }
    g_tsfn = Napi::ThreadSafeFunction::New(
        env,
        info[0].As<Napi::Function>(),
        "key2pad_event_cb",
        100, // Bounded queue: drop events instead of growing without limit
        1
    );
    g_tsfnReady.store(true, std::memory_order_release);
    return env.Undefined();
}

Napi::Value GetPipelineStatus(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    Napi::Object result = Napi::Object::New(env);
    result.Set("running", g_interceptor.IsRunning());
    result.Set("controllerConnected", g_controller.IsConnected());
    result.Set("paused", g_paused.load());
    result.Set("highResTimer", g_rampTimer.HighResolution());
    return result;
}

Napi::Value SetHotkey(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() >= 1 && info[0].IsNumber()) {
        const double vk = info[0].As<Napi::Number>().DoubleValue();
        // The main process validates the key; this only refuses values that are not a VK code.
        if (vk >= 1 && vk <= 0xFE && vk == static_cast<double>(static_cast<uint16_t>(vk))) {
            g_interceptor.SetHotkeyPassthrough(static_cast<uint16_t>(vk));
        } else {
            Napi::RangeError::New(env, "Invalid pause key").ThrowAsJavaScriptException();
            return env.Null();
        }
    }
    return Napi::Number::New(env, g_interceptor.GetHotkey());
}

// Stores the selected keyboard's group id. The hook does not read it: a low-level hook does not report the source device.
Napi::Value SetSelectedKeyboard(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    std::wstring path;
    if (info.Length() >= 1 && info[0].IsString()) {
        std::u16string s = info[0].As<Napi::String>().Utf16Value();
        path.assign(s.begin(), s.end());
    }
    g_interceptor.SetSelectedKeyboard(path);
    return env.Undefined();
}

Napi::Value GetGamepadState(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    GamepadState state = g_translator.GetState();

    Napi::Object result = Napi::Object::New(env);
    result.Set("buttons", Napi::Number::New(env, state.buttons));
    result.Set("leftTrigger", Napi::Number::New(env, state.leftTrigger));
    result.Set("rightTrigger", Napi::Number::New(env, state.rightTrigger));
    result.Set("leftStickX", Napi::Number::New(env, state.leftStickX));
    result.Set("leftStickY", Napi::Number::New(env, state.leftStickY));
    result.Set("rightStickX", Napi::Number::New(env, state.rightStickX));
    result.Set("rightStickY", Napi::Number::New(env, state.rightStickY));
    return result;
}

Napi::Value SetSuppressedKeys(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();

    if (info.Length() < 1 || !info[0].IsArray()) {
        Napi::TypeError::New(env, "Expected array of key codes").ThrowAsJavaScriptException();
        return env.Undefined();
    }

    Napi::Array arr = info[0].As<Napi::Array>();
    std::vector<uint16_t> keys;
    keys.reserve(arr.Length());

    for (uint32_t i = 0; i < arr.Length(); i++) {
        keys.push_back(static_cast<uint16_t>(arr.Get(i).As<Napi::Number>().Uint32Value()));
    }

    g_interceptor.SetSuppressedKeys(keys);
    return env.Undefined();
}

Napi::Value GetLatencyStats(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    auto stats = g_latencyTracker.GetStats();

    Napi::Object result = Napi::Object::New(env);
    result.Set("minUs", Napi::Number::New(env, stats.minUs));
    result.Set("maxUs", Napi::Number::New(env, stats.maxUs));
    result.Set("avgUs", Napi::Number::New(env, stats.avgUs));
    result.Set("p95Us", Napi::Number::New(env, stats.p95Us));
    result.Set("p99Us", Napi::Number::New(env, stats.p99Us));
    result.Set("count", Napi::Number::New(env, stats.count));
    return result;
}

Napi::Value ResetLatencyStats(const Napi::CallbackInfo& info) {
    g_latencyTracker.Reset();
    return info.Env().Undefined();
}

static std::string WideToUtf8(const std::wstring& w) {
    if (w.empty()) return {};
    int size = WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()),
                                    nullptr, 0, nullptr, nullptr);
    std::string out(size, '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()),
                        out.data(), size, nullptr, nullptr);
    return out;
}

Napi::Value EnumerateKeyboardsApi(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    auto devices = EnumerateKeyboards();

    Napi::Array arr = Napi::Array::New(env, devices.size());
    for (size_t i = 0; i < devices.size(); ++i) {
        const auto& dev = devices[i];
        Napi::Object obj = Napi::Object::New(env);
        obj.Set("path", Napi::String::New(env, WideToUtf8(dev.path)));
        obj.Set("name", Napi::String::New(env, WideToUtf8(dev.name)));
        if (dev.vid != 0) {
            char vidBuf[8]; snprintf(vidBuf, sizeof(vidBuf), "%04X", dev.vid);
            obj.Set("vid", Napi::String::New(env, vidBuf));
        }
        if (dev.pid != 0) {
            char pidBuf[8]; snprintf(pidBuf, sizeof(pidBuf), "%04X", dev.pid);
            obj.Set("pid", Napi::String::New(env, pidBuf));
        }
        Napi::Array paths = Napi::Array::New(env, dev.instancePaths.size());
        for (size_t j = 0; j < dev.instancePaths.size(); ++j) {
            paths[static_cast<uint32_t>(j)] = Napi::String::New(env, WideToUtf8(dev.instancePaths[j]));
        }
        obj.Set("instancePaths", paths);
        arr[static_cast<uint32_t>(i)] = obj;
    }
    return arr;
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
    // An exit without stopPipeline still joins the ramp thread before ViGEm goes away.
    env.AddCleanupHook([]() { ShutDownPipeline(); });
    exports.Set("loadMapping", Napi::Function::New(env, LoadMapping));
    exports.Set("startPipeline", Napi::Function::New(env, StartPipeline));
    exports.Set("stopPipeline", Napi::Function::New(env, StopPipeline));
    exports.Set("getPipelineStatus", Napi::Function::New(env, GetPipelineStatus));
    exports.Set("getGamepadState", Napi::Function::New(env, GetGamepadState));
    exports.Set("setSuppressedKeys", Napi::Function::New(env, SetSuppressedKeys));
    exports.Set("setHotkey", Napi::Function::New(env, SetHotkey));
    exports.Set("getLatencyStats", Napi::Function::New(env, GetLatencyStats));
    exports.Set("resetLatencyStats", Napi::Function::New(env, ResetLatencyStats));
    exports.Set("enumerateKeyboards", Napi::Function::New(env, EnumerateKeyboardsApi));
    exports.Set("setSelectedKeyboard", Napi::Function::New(env, SetSelectedKeyboard));
    exports.Set("setEventCallback", Napi::Function::New(env, SetEventCallback));
    return exports;
}

NODE_API_MODULE(key2pad_native, Init)

} // namespace key2pad
