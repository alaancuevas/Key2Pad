#pragma once

#include "keyboard_interceptor.h"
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
};

struct ButtonBindings {
    std::unordered_map<uint16_t, GamepadButton> keyToButton;
    uint16_t leftTriggerKey = 0;
    uint16_t rightTriggerKey = 0;
};

/**
 * Converts keyboard events into gamepad state.
 * Handles button mapping, stick emulation with digital-to-analog conversion,
 * and trigger emulation.
 */
class TranslatorEngine {
public:
    void ProcessKey(const KeyEvent& event);
    GamepadState GetState() const;

    void SetButtonBindings(const ButtonBindings& bindings);
    void SetLeftStickMapping(const StickMapping& mapping);
    void SetRightStickMapping(const StickMapping& mapping);
    void Reset();

private:
    int16_t CalculateStickAxis(bool negativeDown, bool positiveDown, float sensitivity) const;

    mutable std::mutex stateMutex_;
    GamepadState state_{};
    ButtonBindings buttons_{};
    StickMapping leftStick_{};
    StickMapping rightStick_{};

    std::unordered_map<uint16_t, bool> keyStates_;
};

} // namespace key2pad
