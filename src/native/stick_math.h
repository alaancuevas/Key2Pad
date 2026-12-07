#pragma once

// Target stick position for four direction keys. Header-only and free of Windows headers so
// tests/native/stick_math_test.cpp can build it anywhere. Mirror: src/shared/stick-math.ts.

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace key2pad {

struct StickAxes {
    int16_t x;
    int16_t y;
};

struct StickVector {
    double x;
    double y;
};

// travel is the stick's reach (the profile's sensitivity), clamped to 0..1. With two axes held,
// each one is scaled by 1/sqrt(2) so the stick stays on the circle like a physical stick.
// Unrounded, for the ramp to aim at; StickTarget rounds it.
inline StickVector StickTargetExact(bool up, bool down, bool left, bool right, double travel) {
    const int x = (right ? 1 : 0) - (left ? 1 : 0);
    const int y = (up ? 1 : 0) - (down ? 1 : 0);
    const double reach = std::clamp(travel, 0.0, 1.0);
    const double scale = (x != 0 && y != 0) ? std::sqrt(0.5) : 1.0;
    return StickVector{x * scale * reach * 32767.0, y * scale * reach * 32767.0};
}

inline StickAxes StickTarget(bool up, bool down, bool left, bool right, double travel) {
    const StickVector v = StickTargetExact(up, down, left, right, travel);
    // std::lround rounds half away from zero, the same rule the TypeScript mirror uses.
    return StickAxes{
        static_cast<int16_t>(std::lround(v.x)),
        static_cast<int16_t>(std::lround(v.y))
    };
}

} // namespace key2pad
