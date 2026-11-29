#include "translator_engine.h"
#include <algorithm>
#include <cmath>

namespace key2pad {

void TranslatorEngine::ProcessKey(const KeyEvent& event) {
    std::lock_guard lock(stateMutex_);

    keyStates_[event.vkCode] = event.isDown;

    auto it = buttons_.keyToButton.find(event.vkCode);
    if (it != buttons_.keyToButton.end()) {
        if (event.isDown) {
            state_.buttons |= static_cast<uint16_t>(it->second);
        } else {
            state_.buttons &= ~static_cast<uint16_t>(it->second);
        }
    }

    if (event.vkCode == buttons_.leftTriggerKey) {
        state_.leftTrigger = event.isDown ? 255 : 0;
    }
    if (event.vkCode == buttons_.rightTriggerKey) {
        state_.rightTrigger = event.isDown ? 255 : 0;
    }

    {
        bool up = keyStates_[leftStick_.up];
        bool down = keyStates_[leftStick_.down];
        bool left = keyStates_[leftStick_.left];
        bool right = keyStates_[leftStick_.right];

        state_.leftStickY = CalculateStickAxis(down, up, leftStick_.sensitivity);
        state_.leftStickX = CalculateStickAxis(left, right, leftStick_.sensitivity);
    }

    {
        bool up = keyStates_[rightStick_.up];
        bool down = keyStates_[rightStick_.down];
        bool left = keyStates_[rightStick_.left];
        bool right = keyStates_[rightStick_.right];

        state_.rightStickY = CalculateStickAxis(down, up, rightStick_.sensitivity);
        state_.rightStickX = CalculateStickAxis(left, right, rightStick_.sensitivity);
    }
}

GamepadState TranslatorEngine::GetState() const {
    std::lock_guard lock(stateMutex_);
    return state_;
}

void TranslatorEngine::SetButtonBindings(const ButtonBindings& bindings) {
    std::lock_guard lock(stateMutex_);
    buttons_ = bindings;
}

void TranslatorEngine::SetLeftStickMapping(const StickMapping& mapping) {
    std::lock_guard lock(stateMutex_);
    leftStick_ = mapping;
}

void TranslatorEngine::SetRightStickMapping(const StickMapping& mapping) {
    std::lock_guard lock(stateMutex_);
    rightStick_ = mapping;
}

void TranslatorEngine::Reset() {
    std::lock_guard lock(stateMutex_);
    state_ = {};
    keyStates_.clear();
}

int16_t TranslatorEngine::CalculateStickAxis(
    bool negativeDown, bool positiveDown, float sensitivity
) const {
    if (negativeDown == positiveDown) {
        return 0; // Both or neither pressed: centered
    }

    // Digital to analog: full deflection scaled by sensitivity
    float value = positiveDown ? 1.0f : -1.0f;
    value *= sensitivity;
    value = std::clamp(value, -1.0f, 1.0f);

    return static_cast<int16_t>(value * 32767.0f);
}

} // namespace key2pad
