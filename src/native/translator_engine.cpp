#include "translator_engine.h"
#include <algorithm>
#include <chrono>
#include <cmath>

namespace key2pad {

namespace {

// Read only while holding stateMutex_, so a step can never see a base newer than its own clock.
double NowMs() {
    return std::chrono::duration<double, std::milli>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
}

int16_t EmitAxis(long value) {
    return static_cast<int16_t>(std::clamp<long>(value, -32768, 32767));
}

uint8_t EmitTrigger(const RampAxis& axis) {
    return static_cast<uint8_t>(std::clamp<long>(RampEmit(axis), 0, 255));
}

} // namespace

void TranslatorEngine::ProcessKey(const KeyEvent& event) {
    std::lock_guard lock(stateMutex_);
    const double now = NowMs();

    keyStates_[event.vkCode] = event.isDown;

    auto it = buttons_.keyToButton.find(event.vkCode);
    if (it != buttons_.keyToButton.end()) {
        if (event.isDown) {
            state_.buttons |= static_cast<uint16_t>(it->second);
        } else {
            state_.buttons &= ~static_cast<uint16_t>(it->second);
        }
    }

    const TriggerSettings& lt = buttons_.leftTriggerSettings;
    const TriggerSettings& rt = buttons_.rightTriggerSettings;
    if (event.vkCode == buttons_.leftTriggerKey || (lt.levelKey != 0 && event.vkCode == lt.levelKey)) {
        SetTriggerTargetLocked(leftTrigger_, buttons_.leftTriggerKey, buttons_.leftTriggerRampMs, lt, now);
    }
    if (event.vkCode == buttons_.rightTriggerKey || (rt.levelKey != 0 && event.vkCode == rt.levelKey)) {
        SetTriggerTargetLocked(rightTrigger_, buttons_.rightTriggerKey, buttons_.rightTriggerRampMs, rt, now);
    }

    StickRampSetKeys(leftRamp_, keyStates_[leftStick_.up], keyStates_[leftStick_.down],
                     keyStates_[leftStick_.left], keyStates_[leftStick_.right], leftStick_.sensitivity,
                     leftStick_.rampMs, now, leftStick_.releaseMs);
    StickRampSetKeys(rightRamp_, keyStates_[rightStick_.up], keyStates_[rightStick_.down],
                     keyStates_[rightStick_.left], keyStates_[rightStick_.right], rightStick_.sensitivity,
                     rightStick_.rampMs, now, rightStick_.releaseMs);

    EmitLocked();
}

void TranslatorEngine::Step() {
    std::lock_guard lock(stateMutex_);
    const double now = NowMs();
    StickRampStep(leftRamp_, now);
    StickRampStep(rightRamp_, now);
    RampStep(leftTrigger_, now);
    RampStep(rightTrigger_, now);
    EmitLocked();
}

TranslatorSnapshot TranslatorEngine::Snapshot() const {
    std::lock_guard lock(stateMutex_);
    return TranslatorSnapshot{state_, RampingLocked()};
}

GamepadState TranslatorEngine::GetState() const {
    std::lock_guard lock(stateMutex_);
    return state_;
}

void TranslatorEngine::EmitLocked() {
    const StickEmit left = StickRampEmit(leftRamp_);
    const StickEmit right = StickRampEmit(rightRamp_);
    state_.leftStickX = EmitAxis(left.x);
    state_.leftStickY = EmitAxis(left.y);
    state_.rightStickX = EmitAxis(right.x);
    state_.rightStickY = EmitAxis(right.y);
    state_.leftTrigger = EmitTrigger(leftTrigger_);
    state_.rightTrigger = EmitTrigger(rightTrigger_);
}

// The trigger moves toward the cap, or the level while its level key is held too, and back to 0.
void TranslatorEngine::SetTriggerTargetLocked(RampAxis& axis, uint16_t key, double rampMs,
                                              const TriggerSettings& settings, double nowMs) {
    const bool keyDown = key != 0 && keyStates_[key];
    const bool levelDown = settings.levelKey != 0 && keyStates_[settings.levelKey];
    const double target = TriggerTarget(keyDown, levelDown, settings.maxValue, settings.levelValue);
    const RampShape shape{kTriggerScale, settings.releaseMs, kTriggerScale * settings.startValue};
    RampSetTarget(axis, target, rampMs, nowMs, shape);
}

bool TranslatorEngine::RampingLocked() const {
    return leftRamp_.ramping || rightRamp_.ramping || leftTrigger_.ramping || rightTrigger_.ramping;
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
    leftRamp_ = {};
    rightRamp_ = {};
    leftTrigger_ = {};
    rightTrigger_ = {};
}

} // namespace key2pad
