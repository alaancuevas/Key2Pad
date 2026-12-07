#pragma once

// Smoothing for one stick driven by four keys. Header-only and free of Windows headers so
// tests/native/stick_ramp_test.cpp can build it anywhere.
// Mirror: src/shared/stick-ramp.ts. Both are checked against tests/fixtures/stick-ramp-cases.txt.
//
// The stick is a point: k, the share of its travel (0..1), and an angle in degrees.
// - From rest, k rises from 0 to 1 over rampMs toward the asked direction.
// - Releasing every key drops k to 0 at once. A key within kResumeMs picks the point up again.
//   With a release time instead, k falls to 0 over releaseMs and the angle stays where the keys
//   left it, so the stick goes straight back to center; a key meanwhile carries on from there.
// - A new direction up to 90 degrees away turns along the rim at 90 degrees per kTurnMs and keeps k.
// - A new direction more than 90 degrees away (a reversal) starts from rest.
// - When keys outrun the turn, the angle is pulled to within 90 degrees of the asked direction, by
//   at most kMaxClipDeg and once per kClipWindowMs; past that, it starts from rest.
//
// No statement mixes a product with a sum (a * b + c): clang may fuse it into one instruction and
// round differently from MSVC and JavaScript. Each product gets its own variable.

#include <algorithm>
#include <cmath>

#include "stick_math.h"

namespace key2pad {

constexpr double kTurnMs = 125.0;
constexpr double kMaxLagDeg = 90.0;
constexpr double kMaxClipDeg = 25.0;
constexpr double kClipWindowMs = 16.0;
constexpr double kResumeMs = 100.0;

struct StickRamp {
    double k = 0.0;
    double angle = 0.0;
    double targetAngle = 0.0;
    double kRate = 0.0;
    double angleRate = 0.0;
    double baseMs = 0.0;
    bool ramping = false;
    int dir = -1;
    double travel = 1.0;
    double heldK = 0.0;
    double heldAngle = 0.0;
    int heldDir = -1;
    double releasedAt = -1e18;
    double lastClipAt = -1e18;
    // While releasing: the direction it had (for the output) and how fast k falls.
    int releaseDir = -1;
    double releaseRate = 0.0;
};

// Direction index 0..7 counterclockwise from right (2 = up, 4 = left, 6 = down), or -1 for none.
inline int StickDirIndex(bool up, bool down, bool left, bool right) {
    const int x = (right ? 1 : 0) - (left ? 1 : 0);
    const int y = (up ? 1 : 0) - (down ? 1 : 0);
    static const int kTable[3][3] = {{5, 6, 7}, {4, -1, 0}, {3, 2, 1}};
    return kTable[y + 1][x + 1];
}

// Steps of 45 degrees between two directions, 0..4.
inline int StickDirSteps(int a, int b) {
    const int d = ((a - b) % 8 + 8) % 8;
    return d > 4 ? 8 - d : d;
}

inline double StickWrap360(double a) {
    if (a < 0.0) a += 360.0;
    if (a >= 360.0) a -= 360.0;
    return a;
}

// Signed difference to - from, in (-180, 180].
inline double StickAngleDiff(double to, double from) {
    double d = to - from;
    while (d > 180.0) d -= 360.0;
    while (d <= -180.0) d += 360.0;
    return d;
}

// Advances k and the angle to nowMs and returns whether the stick is still moving. A nowMs earlier
// than the base advances nothing.
inline bool StickRampStep(StickRamp& s, double nowMs) {
    if (!s.ramping) return false;
    const double dt = (std::max)(0.0, nowMs - s.baseMs);
    s.baseMs = (std::max)(s.baseMs, nowMs);

    if (s.dir < 0) {
        // Releasing: only k falls; the angle stays.
        const double fall = s.releaseRate * dt;
        s.k = s.k <= fall + 1e-12 ? 0.0 : s.k - fall;
        if (s.k == 0.0) s.releaseDir = -1;
        s.ramping = s.k > 0.0;
        return s.ramping;
    }

    const double dk = s.kRate * dt;
    const double kLeft = 1.0 - s.k;
    s.k = kLeft <= dk + 1e-12 ? 1.0 : s.k + dk;

    const double da = StickAngleDiff(s.targetAngle, s.angle);
    const double turn = s.angleRate * dt;
    if (std::fabs(da) <= turn + 1e-9) {
        s.angle = s.targetAngle;
    } else {
        s.angle = StickWrap360(da > 0.0 ? s.angle + turn : s.angle - turn);
    }
    s.ramping = !(s.k == 1.0 && s.angle == s.targetAngle);
    return s.ramping;
}

// Applies the held keys at nowMs. travel is the profile's sensitivity, clamped to 0..1. releaseMs 0
// releases at once; the validator keeps any other value at 100 ms or more.
inline void StickRampSetKeys(StickRamp& s, bool up, bool down, bool left, bool right, double travel,
                             double rampMs, double nowMs, double releaseMs = 0.0) {
    travel = (std::min)((std::max)(travel, 0.0), 1.0);
    const int dir = StickDirIndex(up, down, left, right);
    // Keyboard auto-repeat, or a key of another control: nothing changes.
    if (dir == s.dir && travel == s.travel) return;
    if (s.ramping) StickRampStep(s, nowMs);
    s.travel = travel;

    // Already releasing (a travel change, or no key again): keep going down.
    if (dir < 0 && s.dir < 0 && s.releaseDir >= 0) return;
    if (dir < 0 && releaseMs > 0.0 && s.k > 0.0) {
        s.releaseDir = s.dir;
        s.dir = -1;
        s.releaseRate = 1.0 / releaseMs;
        s.baseMs = nowMs;
        s.ramping = true;
        return;
    }

    if (dir < 0) {
        if (s.k > 0.0) {
            s.heldK = s.k;
            s.heldAngle = s.angle;
            s.heldDir = s.dir;
            s.releasedAt = nowMs;
        }
        s.dir = -1;
        s.k = 0.0;
        s.ramping = false;
        return;
    }

    const double target = dir * 45.0;
    int fromDir = s.dir >= 0 ? s.dir : s.releaseDir;
    s.releaseDir = -1;
    if (s.k == 0.0 && nowMs - s.releasedAt <= kResumeMs) {
        s.k = s.heldK;
        s.angle = s.heldAngle;
        fromDir = s.heldDir;
    }
    s.releasedAt = -1e18;
    if (s.k > 0.0 && fromDir >= 0 && StickDirSteps(dir, fromDir) > 2) s.k = 0.0;
    if (s.k == 0.0) s.angle = target;

    const double lag = StickAngleDiff(target, s.angle);
    if (s.k > 0.0 && std::fabs(lag) > kMaxLagDeg) {
        const double excess = std::fabs(lag) - kMaxLagDeg;
        if (excess <= kMaxClipDeg && nowMs - s.lastClipAt > kClipWindowMs) {
            s.angle = StickWrap360(lag > 0.0 ? target - kMaxLagDeg : target + kMaxLagDeg);
            s.lastClipAt = nowMs;
        } else {
            s.k = 0.0;
            s.angle = target;
        }
    }

    s.dir = dir;
    s.targetAngle = target;
    if (rampMs <= 0.0) {
        s.k = 1.0;
        s.angle = target;
        s.ramping = false;
        return;
    }
    s.baseMs = nowMs;
    s.kRate = 1.0 / rampMs;
    s.angleRate = 90.0 / kTurnMs;
    s.ramping = !(s.k == 1.0 && s.angle == target);
}

// Degrees between the emitted angle and the asked direction (0 with no direction or at rest).
inline double StickRampLag(const StickRamp& s) {
    if (s.dir < 0 || s.k == 0.0) return 0.0;
    return std::fabs(StickAngleDiff(s.targetAngle, s.angle));
}

struct StickEmit {
    long x;
    long y;
};

// On the asked direction the output is StickTargetExact scaled by k, so at rest and at the end of
// a turn it equals StickTarget. Only mid-turn uses cos and sin.
inline StickEmit StickRampEmit(const StickRamp& s) {
    const int dir = s.dir >= 0 ? s.dir : s.releaseDir;
    if (dir < 0 || s.k == 0.0) return StickEmit{0, 0};
    if (s.angle == s.targetAngle) {
        static const bool kKeys[8][4] = {  // up, down, left, right
            {false, false, false, true}, {true, false, false, true},  {true, false, false, false},
            {true, false, true, false},  {false, false, true, false}, {false, true, true, false},
            {false, true, false, false}, {false, true, false, true}};
        const bool* keys = kKeys[dir];
        const StickVector v = StickTargetExact(keys[0], keys[1], keys[2], keys[3], s.travel);
        const double vx = v.x * s.k;
        const double vy = v.y * s.k;
        return StickEmit{std::lround(vx), std::lround(vy)};
    }
    const double reach = 32767.0 * s.travel;
    const double r = reach * s.k;
    const double rad = s.angle * (3.14159265358979323846 / 180.0);
    const double cx = r * std::cos(rad);
    const double cy = r * std::sin(rad);
    return StickEmit{std::lround(cx), std::lround(cy)};
}

} // namespace key2pad
