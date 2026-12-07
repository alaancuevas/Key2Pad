#pragma once

// Ramp from the emitted value toward the target on one axis (sticks use stick_ramp.h).
// Header-only and free of Windows headers so tests/native/ramp_math_test.cpp can build it anywhere.
// Mirror: src/shared/ramp-math.ts. Both are checked against tests/fixtures/ramp-cases.txt and
// tests/fixtures/ramp-fuzz.txt.
//
// Two modes:
// - Without a scale (the default): the value only ramps away from 0, at |target| per rampMs, so a
//   press from 0 takes rampMs. Every move toward 0 is at once: releasing, a target nearer 0 than
//   the value, or reversing (which then ramps from 0 to the new target).
// - With a scale (triggers, targets >= 0): the value moves like a pedal, at scale per rampMs going
//   up and scale per releaseMs going down (0 = at once). A floor makes pressing start there and
//   releasing let go once the value reaches it, since a game reads nothing below its dead zone.
// The value is kept as a double and rounded only when emitted, so a slow ramp on the 0..255 trigger
// scale still advances on every 4 ms step. No statement mixes a product with a sum, so no compiler
// fuses a multiply and an add and the two sides stay identical.

#include <algorithm>
#include <cmath>

namespace key2pad {

struct RampAxis {
    double value = 0.0;
    double target = 0.0;
    double rampMs = 0.0;
    double baseMs = 0.0;
    bool ramping = false;
    double scale = 0.0;
    double releaseMs = 0.0;
    double floor = 0.0;
};

// Pedal mode settings for RampSetTarget; without them the ramp has no scale.
struct RampShape {
    double scale = 0.0;
    double releaseMs = 0.0;
    double floor = 0.0;
};

// Covers the floating point error of summing many small steps, so the last step lands on target.
constexpr double kRampEpsilon = 1e-9;

// Advances the ramp to nowMs and returns whether it is still running. A nowMs earlier than the
// base advances nothing.
inline bool RampStep(RampAxis& axis, double nowMs) {
    if (!axis.ramping) return false;
    const double dt = (std::max)(0.0, nowMs - axis.baseMs);
    axis.baseMs = (std::max)(axis.baseMs, nowMs);

    if (axis.scale > 0.0) {
        const bool up = axis.target > axis.value;
        const double ms = up ? axis.rampMs : axis.releaseMs;
        const double moved = axis.scale * dt;
        const double step = moved / ms;
        const double remaining = std::fabs(axis.target - axis.value);
        if (remaining <= step + kRampEpsilon) {
            axis.value = axis.target;
            axis.ramping = false;
        } else {
            axis.value += up ? step : -step;
        }
        if (axis.target == 0.0 && axis.value <= axis.floor) {
            axis.value = 0.0;
            axis.ramping = false;
        }
        return axis.ramping;
    }

    const double step = std::fabs(axis.target) * dt / axis.rampMs;
    const double remaining = std::fabs(axis.target - axis.value);
    if (remaining <= step + kRampEpsilon) {
        axis.value = axis.target;
        axis.ramping = false;
    } else {
        axis.value += axis.target > axis.value ? step : -step;
    }
    return axis.ramping;
}

// Sets a new target at nowMs. An unchanged target (keyboard auto-repeat) changes nothing.
inline void RampSetTarget(RampAxis& axis, double target, double rampMs, double nowMs,
                          const RampShape& shape = {}) {
    if (target == axis.target) return;
    // Bring a running ramp up to now first, so the time since its last step is not lost.
    if (axis.ramping) RampStep(axis, nowMs);
    axis.target = target;
    axis.scale = shape.scale;

    if (shape.scale > 0.0) {
        axis.releaseMs = shape.releaseMs;
        // A floor above the target (a profile edited by hand) would skip the ramp: cap it.
        const double floor = (std::max)(0.0, shape.floor);
        axis.floor = target > 0.0 ? (std::min)(floor, target) : floor;
        const bool up = target > axis.value;
        if (up && axis.value < axis.floor) axis.value = axis.floor;
        if (target == 0.0 && axis.value <= axis.floor) axis.value = 0.0;
        const double ms = up ? rampMs : shape.releaseMs;
        if (axis.value == target || ms <= 0.0) {
            axis.value = target;
            axis.ramping = false;
            return;
        }
        axis.rampMs = rampMs;
        axis.baseMs = nowMs;
        axis.ramping = true;
        return;
    }

    const bool reversed = axis.value != 0.0 && (target > 0.0) != (axis.value > 0.0);
    if (target == 0.0 || reversed) axis.value = 0.0;

    if (std::fabs(target) <= std::fabs(axis.value) || rampMs <= 0.0) {
        axis.value = target;
        axis.ramping = false;
        return;
    }
    axis.rampMs = rampMs;
    axis.baseMs = nowMs;
    axis.ramping = true;
}

// std::lround rounds half away from zero, the same rule the TypeScript mirror uses.
inline long RampEmit(const RampAxis& axis) {
    return std::lround(axis.value);
}

constexpr double kTriggerScale = 255.0;

// A trigger's target from its keys: 0 released, the level while its level key is held too,
// otherwise the cap. maxValue and levelValue are fractions of the full trigger.
inline double TriggerTarget(bool keyDown, bool levelDown, double maxValue, double levelValue) {
    if (!keyDown) return 0.0;
    const double fraction = levelDown ? levelValue : maxValue;
    return kTriggerScale * fraction;
}

} // namespace key2pad
