#pragma once

#include "keyboard_interceptor.h"
#include "ramp_math.h"
#include "stick_ramp.h"
#include <array>
#include <cstdint>
#include <mutex>
#include <unordered_map>

namespace key2pad {

struct GamepadState {
    // Buttons (bitfield matching XUSB_BUTTON)
    uint16_t buttons = 0;

    // Triggers (0-255)
    uint8_t leftTrigger = 0;
    uint8_t rightTrigger = 0;

    // Sticks (-32768 to 32767)
    int16_t leftStickX = 0;
    int16_t leftStickY = 0;
    int16_t rightStickX = 0;
    int16_t rightStickY = 0;
};

enum class GamepadButton : uint16_t {
    DPadUp     = 0x0001,
    DPadDown   = 0x0002,
    DPadLeft   = 0x0004,
    DPadRight  = 0x0008,
    Start      = 0x0010,
    Back       = 0x0020,
    LeftThumb  = 0x0040,
    RightThumb = 0x0080,
    LB         = 0x0100,
    RB         = 0x0200,
    Guide      = 0x0400,
    A          = 0x1000,
    B          = 0x2000,
    X          = 0x4000,
    Y          = 0x8000
};

struct StickMapping {
    uint16_t up = 0;
    uint16_t down = 0;
    uint16_t left = 0;
    uint16_t right = 0;
    float deadzone = 0.1f;
    float sensitivity = 1.0f;
    double rampMs = 0.0;
    double releaseMs = 0.0;
};

// Driving settings of one trigger; the defaults are those from before 2.2 (the ramp still applies).
struct TriggerSettings {
    double releaseMs = 0.0;
    double maxValue = 1.0;
    double startValue = 0.0;
    uint16_t levelKey = 0;
    double levelValue = 1.0;
};

struct ButtonBindings {
    std::unordered_map<uint16_t, GamepadButton> keyToButton;
    uint16_t leftTriggerKey = 0;
    uint16_t rightTriggerKey = 0;
    double leftTriggerRampMs = 0.0;
    double rightTriggerRampMs = 0.0;
    TriggerSettings leftTriggerSettings{};
    TriggerSettings rightTriggerSettings{};
};

struct TranslatorSnapshot {
    GamepadState state;
    bool ramping;
};

/**
 * Converts keyboard events into gamepad state. Keys set targets; sticks ramp and turn toward them
 * (stick_ramp.h), triggers ramp (ramp_math.h), and Step() advances both. GetState() is always the
 * emitted state.
 */
class TranslatorEngine {
public:
    void ProcessKey(const KeyEvent& event);
    void Step();
    TranslatorSnapshot Snapshot() const;
    GamepadState GetState() const;

    void SetButtonBindings(const ButtonBindings& bindings);
    void SetLeftStickMapping(const StickMapping& mapping);
    void SetRightStickMapping(const StickMapping& mapping);
    void Reset();

private:
    void EmitLocked();
    bool RampingLocked() const;
    void SetTriggerTargetLocked(RampAxis& axis, uint16_t key, double rampMs, const TriggerSettings& settings,
                                double nowMs);

    mutable std::mutex stateMutex_;
    GamepadState state_{};
    ButtonBindings buttons_{};
    StickMapping leftStick_{};
    StickMapping rightStick_{};

    StickRamp leftRamp_{};
    StickRamp rightRamp_{};
    RampAxis leftTrigger_{};
    RampAxis rightTrigger_{};

    std::unordered_map<uint16_t, bool> keyStates_;
};

} // namespace key2pad
