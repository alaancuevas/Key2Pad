#include "translator_engine.h"
#include "stick_math.h"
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

        const StickAxes axes = StickTarget(up, down, left, right, leftStick_.sensitivity);
        state_.leftStickX = axes.x;
        state_.leftStickY = axes.y;
    }

    {
        bool up = keyStates_[rightStick_.up];
        bool down = keyStates_[rightStick_.down];
        bool left = keyStates_[rightStick_.left];
        bool right = keyStates_[rightStick_.right];

        const StickAxes axes = StickTarget(up, down, left, right, rightStick_.sensitivity);
        state_.rightStickX = axes.x;
        state_.rightStickY = axes.y;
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

} // namespace key2pad
