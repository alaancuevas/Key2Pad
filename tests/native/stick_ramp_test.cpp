// Checks stick_ramp.h against tests/fixtures/stick-ramp-cases.txt, tests/fixtures/stick-ramp-fuzz.txt and
// tests/fixtures/stick-release-fuzz.txt, the tables the TypeScript mirror also reads.
// Build: c++ -std=c++17 -I src/native tests/native/stick_ramp_test.cpp
// Run from the repository root. With --golden or --golden-release it prints that fuzz table instead.
//
// Besides the table's expectations, every state of each run (each step) is checked against:
// - the emitted angle is at most 90 degrees from the asked direction;
// - with no asked direction and nothing releasing, k is 0; with no key and not moving, the output is 0;
// - no axis goes past 32767;
// - between two states up to 16 ms apart, both at 50 % of the travel or more, the angle moves at
//   most kMaxClipDeg + 90 * dt / kTurnMs (+0.05 for rounding). Only with rampMs >= 32: with
//   shorter ramps (Instant included) a reversal reaches half travel within one read, as in 2.1.

#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <deque>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "stick_math.h"
#include "stick_ramp.h"

namespace {

using key2pad::StickRamp;

struct Sample {
    double t;
    double angle;
    bool high;
};

// Replays key changes and steps on one stick, and checks the invariants on every step.
struct Harness {
    StickRamp stick{};
    double rampMs = 0.0;
    double releaseMs = 0.0;
    double travel = 1.0;
    bool up = false, down = false, left = false, right = false;
    std::deque<Sample> recent;
    bool wasHigh = false;
    int drops = 0;
    int violations = 0;
    std::string where;

    void Start(double ramp) {
        stick = StickRamp{};
        rampMs = ramp;
        releaseMs = 0.0;
        travel = 1.0;
        up = down = left = right = false;
        recent.clear();
        wasHigh = false;
        drops = 0;
    }

    double Magnitude(const key2pad::StickEmit& e) const {
        const double full = 32767.0 * std::fmin(std::fmax(travel, 0.0), 1.0);
        return full > 0.0 ? std::hypot(static_cast<double>(e.x), static_cast<double>(e.y)) / full : 0.0;
    }

    void TrackDrops() {
        const double mag = Magnitude(key2pad::StickRampEmit(stick));
        const bool anyKey = up || down || left || right;
        if (anyKey && wasHigh && mag < 0.5) {
            ++drops;
            wasHigh = false;
        }
        if (mag >= 0.5) wasHigh = true;
        if (!anyKey) wasHigh = false;
    }

    void Keys(const std::string& spec, double now) {
        up = spec.find('W') != std::string::npos;
        left = spec.find('A') != std::string::npos;
        down = spec.find('S') != std::string::npos;
        right = spec.find('D') != std::string::npos;
        key2pad::StickRampSetKeys(stick, up, down, left, right, travel, rampMs, now, releaseMs);
        TrackDrops();
    }

    void Fail(const char* what, double now, double value) {
        ++violations;
        if (violations <= 10) std::fprintf(stderr, "FAIL %s %s at %.3f: %.4f\n", where.c_str(), what, now, value);
    }

    void Step(double now) {
        key2pad::StickRampStep(stick, now);
        TrackDrops();
        const key2pad::StickEmit e = key2pad::StickRampEmit(stick);
        const double lag = key2pad::StickRampLag(stick);
        if (lag > 90.0 + 1e-9) Fail("lag", now, lag);
        if (std::labs(e.x) > 32767 || std::labs(e.y) > 32767) Fail("axis", now, static_cast<double>(std::labs(e.x) > std::labs(e.y) ? e.x : e.y));
        if (stick.dir < 0 && stick.releaseDir < 0 && stick.k != 0.0) Fail("rest k", now, stick.k);
        const bool anyKey = up || down || left || right;
        if (!anyKey && !stick.ramping && (e.x != 0 || e.y != 0)) Fail("rest output", now, static_cast<double>(std::labs(e.x) + std::labs(e.y)));
        if (rampMs < 32.0) return;
        const bool high = Magnitude(e) >= 0.5;
        const double angle = std::atan2(static_cast<double>(e.y), static_cast<double>(e.x)) * (180.0 / 3.14159265358979323846);
        while (!recent.empty() && now - recent.front().t > 16.0) recent.pop_front();
        if (high) {
            for (const Sample& s : recent) {
                if (!s.high) continue;
                double jump = std::fabs(angle - s.angle);
                if (jump > 180.0) jump = 360.0 - jump;
                const double turn = 90.0 * (now - s.t);
                const double bound = key2pad::kMaxClipDeg + turn / key2pad::kTurnMs + 0.05;
                if (jump > bound) Fail("jump", now, jump - bound);
            }
        }
        recent.push_back(Sample{now, angle, high});
    }
};

int Table(const char* path, int& checks) {
    std::ifstream file(path);
    if (!file) {
        std::fprintf(stderr, "cannot open %s\n", path);
        return -1;
    }
    Harness h;
    int cases = 0;
    int failures = 0;
    int lineNo = 0;
    std::string line;
    while (std::getline(file, line)) {
        ++lineNo;
        if (line.empty() || line[0] == '#') continue;
        std::istringstream row(line);
        std::string op;
        row >> op;
        h.where = "line " + std::to_string(lineNo);
        bool ok = true;
        if (op == "ramp") {
            double ramp;
            ok = static_cast<bool>(row >> ramp);
            if (ok) h.Start(ramp);
            ++cases;
        } else if (op == "travel") {
            ok = static_cast<bool>(row >> h.travel);
        } else if (op == "release") {
            ok = static_cast<bool>(row >> h.releaseMs);
        } else if (op == "keys") {
            std::string spec;
            double now;
            ok = static_cast<bool>(row >> spec >> now);
            if (ok) h.Keys(spec, now);
        } else if (op == "reset") {
            h.stick = StickRamp{};
        } else if (op == "step") {
            double now;
            ok = static_cast<bool>(row >> now);
            if (ok) h.Step(now);
        } else if (op == "run") {
            double from, to, every;
            ok = static_cast<bool>(row >> from >> to >> every) && every > 0;
            for (double now = from; ok && now <= to; now += every) h.Step(now);
        } else if (op == "expect" || op == "expect~") {
            long x, y;
            int ramping;
            ok = static_cast<bool>(row >> x >> y >> ramping);
            if (ok) {
                ++checks;
                const long tol = op == "expect~" ? 1 : 0;
                const key2pad::StickEmit e = key2pad::StickRampEmit(h.stick);
                if (std::labs(e.x - x) > tol || std::labs(e.y - y) > tol || h.stick.ramping != (ramping == 1)) {
                    ++failures;
                    std::fprintf(stderr, "FAIL line %d: %s -> %ld %ld %d\n", lineNo, line.c_str(), e.x, e.y, h.stick.ramping ? 1 : 0);
                }
            }
        } else if (op == "drops") {
            int n;
            ok = static_cast<bool>(row >> n);
            if (ok) {
                ++checks;
                if (h.drops != n) {
                    ++failures;
                    std::fprintf(stderr, "FAIL line %d: %s -> %d\n", lineNo, line.c_str(), h.drops);
                }
            }
        } else {
            ok = false;
        }
        if (!ok) {
            std::fprintf(stderr, "bad row at line %d: %s\n", lineNo, line.c_str());
            return -1;
        }
    }
    failures += h.violations;
    std::printf("table: %d cases, %d checks, %d invariant failures\n", cases, checks, h.violations);
    return failures;
}

// xorshift32, identical in the TypeScript mirror.
struct Rng {
    uint32_t s;
    uint32_t Next() {
        s ^= s << 13;
        s ^= s >> 17;
        s ^= s << 5;
        return s;
    }
};

struct Event {
    int t;
    int key;  // 0 W, 1 S, 2 A, 3 D
    bool down;
};

struct FuzzRun {
    long sumX = 0;
    long sumY = 0;
    long midTurn = 0;
};

constexpr int kFuzzRuns = 2000;
constexpr double kFuzzRamps[2] = {150.0, 300.0};

FuzzRun FuzzOne(Harness& h, int run, double ramp) {
    Rng rng{static_cast<uint32_t>(2026 + run)};
    std::vector<Event> events;
    bool down[4] = {false, false, false, false};
    int t = 0;
    while (t < 1200) {
        t += static_cast<int>(rng.Next() % 60);
        const int key = static_cast<int>(rng.Next() % 4);
        down[key] = !down[key];
        events.push_back(Event{t, key, down[key]});
    }
    h.Start(ramp);
    h.travel = run % 3 == 0 ? 0.6 : 1.0;
    h.where = "fuzz run " + std::to_string(run) + " ramp " + std::to_string(static_cast<int>(ramp));
    bool held[4] = {false, false, false, false};
    FuzzRun out;
    size_t next = 0;
    for (int now = 0; now <= 1300; ++now) {
        while (next < events.size() && events[next].t == now) {
            held[events[next].key] = events[next].down;
            ++next;
            std::string spec;
            if (held[0]) spec += 'W';
            if (held[2]) spec += 'A';
            if (held[1]) spec += 'S';
            if (held[3]) spec += 'D';
            h.Keys(spec.empty() ? "-" : spec, now);
        }
        if (now % 4 != 0) continue;
        h.Step(now);
        const key2pad::StickEmit e = key2pad::StickRampEmit(h.stick);
        out.sumX += e.x;
        out.sumY += e.y;
        if (h.stick.k > 0.0 && h.stick.angle != h.stick.targetAngle) ++out.midTurn;
    }
    return out;
}

int Fuzz(const char* path, bool golden) {
    Harness h;
    std::ifstream file;
    if (!golden) {
        file.open(path);
        if (!file) {
            std::fprintf(stderr, "cannot open %s\n", path);
            return -1;
        }
    }
    int failures = 0;
    for (double ramp : kFuzzRamps) {
        for (int run = 0; run < kFuzzRuns; ++run) {
            const FuzzRun got = FuzzOne(h, run, ramp);
            if (golden) {
                std::printf("%d %d %ld %ld %ld\n", static_cast<int>(ramp), run, got.sumX, got.sumY, got.midTurn);
                continue;
            }
            std::string line;
            while (std::getline(file, line) && (line.empty() || line[0] == '#')) {
            }
            int r, n;
            long sx, sy, mid;
            std::istringstream row(line);
            if (!(row >> r >> n >> sx >> sy >> mid) || r != static_cast<int>(ramp) || n != run) {
                std::fprintf(stderr, "bad fuzz row: %s\n", line.c_str());
                return -1;
            }
            // Mid-turn samples use cos and sin, which may differ by one between libraries.
            if (std::labs(got.sumX - sx) > mid || std::labs(got.sumY - sy) > mid || got.midTurn != mid) {
                ++failures;
                if (failures <= 10) std::fprintf(stderr, "FAIL fuzz ramp %d run %d: %ld %ld %ld\n", r, n, got.sumX, got.sumY, got.midTurn);
            }
        }
    }
    failures += h.violations;
    if (!golden) std::printf("fuzz: %d runs, %d invariant failures\n", 2 * kFuzzRuns, h.violations);
    return failures;
}

constexpr int kReleaseRuns = 1000;

// With a release time: random ramp and release, key changes and travel changes in mid-run.
FuzzRun FuzzRelease(Harness& h, int run) {
    Rng rng{static_cast<uint32_t>(5050 + run)};
    const double ramps[3] = {0.0, 150.0, 300.0};
    const double ramp = ramps[rng.Next() % 3];
    const uint32_t pick = rng.Next() % 3;
    const double release = pick == 0 ? 150.0 : pick == 1 ? 300.0 : 100.0 + static_cast<double>(rng.Next() % 4901);
    const double travels[3] = {1.0, 0.6, 0.3};
    struct Change {
        int t;
        int key;  // 0 W, 1 S, 2 A, 3 D, -1 travel
        double travel;
    };
    std::vector<Change> changes;
    int t = 0;
    while (t < 1200) {
        t += static_cast<int>(rng.Next() % 60);
        if (rng.Next() % 8 == 0) {
            changes.push_back(Change{t, -1, travels[rng.Next() % 3]});
        } else {
            changes.push_back(Change{t, static_cast<int>(rng.Next() % 4), 0.0});
        }
    }
    h.Start(ramp);
    h.releaseMs = release;
    h.where = "release fuzz run " + std::to_string(run);
    bool held[4] = {false, false, false, false};
    FuzzRun out;
    size_t next = 0;
    for (int now = 0; now <= 1600; ++now) {
        while (next < changes.size() && changes[next].t == now) {
            const Change& c = changes[next++];
            if (c.key < 0) h.travel = c.travel;
            else held[c.key] = !held[c.key];
            std::string spec;
            if (held[0]) spec += 'W';
            if (held[2]) spec += 'A';
            if (held[1]) spec += 'S';
            if (held[3]) spec += 'D';
            h.Keys(spec.empty() ? "-" : spec, now);
        }
        if (now % 4 != 0) continue;
        h.Step(now);
        const key2pad::StickEmit e = key2pad::StickRampEmit(h.stick);
        out.sumX += e.x;
        out.sumY += e.y;
        if (h.stick.k > 0.0 && h.stick.angle != h.stick.targetAngle) ++out.midTurn;
    }
    return out;
}

int ReleaseFuzz(const char* path, bool golden) {
    Harness h;
    std::ifstream file;
    if (!golden) {
        file.open(path);
        if (!file) {
            std::fprintf(stderr, "cannot open %s\n", path);
            return -1;
        }
    } else {
        std::printf("# Release fuzz shared by tests/native/stick_ramp_test.cpp and tests/stick-ramp.test.ts.\n");
        std::printf("# Generated with: stick_ramp_test --golden-release (xorshift32 seeded 5050 + run).\n");
        std::printf("# Columns: run sumX sumY midTurnSamples. Sums may differ by up to midTurnSamples (cos and sin).\n");
    }
    int failures = 0;
    for (int run = 0; run < kReleaseRuns; ++run) {
        const FuzzRun got = FuzzRelease(h, run);
        if (golden) {
            std::printf("%d %ld %ld %ld\n", run, got.sumX, got.sumY, got.midTurn);
            continue;
        }
        std::string line;
        while (std::getline(file, line) && (line.empty() || line[0] == '#')) {
        }
        int n;
        long sx, sy, mid;
        std::istringstream row(line);
        if (!(row >> n >> sx >> sy >> mid) || n != run) {
            std::fprintf(stderr, "bad release fuzz row: %s\n", line.c_str());
            return -1;
        }
        if (std::labs(got.sumX - sx) > mid || std::labs(got.sumY - sy) > mid || got.midTurn != mid) {
            ++failures;
            if (failures <= 10) std::fprintf(stderr, "FAIL release fuzz run %d: %ld %ld %ld\n", n, got.sumX, got.sumY, got.midTurn);
        }
    }
    failures += h.violations;
    if (!golden) std::printf("release fuzz: %d runs, %d invariant failures\n", kReleaseRuns, h.violations);
    return failures;
}

// With rampMs 0 the stick is exactly StickTarget at every key change, as in 2.1.
int Negative() {
    Rng rng{77};
    const double travels[4] = {1.0, 0.6, 3.0, 0.1};
    int failures = 0;
    int checks = 0;
    for (double travel : travels) {
        StickRamp s{};
        for (int i = 0; i < 5000; ++i) {
            const uint32_t m = rng.Next() % 16;
            const bool up = m & 1, down = m & 2, left = m & 4, right = m & 8;
            key2pad::StickRampSetKeys(s, up, down, left, right, travel, 0.0, i);
            key2pad::StickRampStep(s, i);
            const key2pad::StickEmit e = key2pad::StickRampEmit(s);
            const key2pad::StickAxes want = key2pad::StickTarget(up, down, left, right, travel);
            ++checks;
            if (e.x != want.x || e.y != want.y) {
                ++failures;
                if (failures <= 10) std::fprintf(stderr, "FAIL instant travel %.1f mask %u: %ld %ld vs %d %d\n", travel, m, e.x, e.y, want.x, want.y);
            }
        }
    }
    std::printf("instant: %d checks, %d failures\n", checks, failures);
    return failures;
}

} // namespace

int main(int argc, char** argv) {
    const bool golden = argc > 1 && std::strcmp(argv[1], "--golden") == 0;
    if (golden) return Fuzz(nullptr, true) == 0 ? 0 : 1;
    if (argc > 1 && std::strcmp(argv[1], "--golden-release") == 0) return ReleaseFuzz(nullptr, true) == 0 ? 0 : 1;

    int checks = 0;
    const int table = Table("tests/fixtures/stick-ramp-cases.txt", checks);
    const int fuzz = Fuzz("tests/fixtures/stick-ramp-fuzz.txt", false);
    const int release = ReleaseFuzz("tests/fixtures/stick-release-fuzz.txt", false);
    const int negative = Negative();
    if (table < 0 || fuzz < 0 || release < 0 || checks == 0) return 2;
    const int failures = table + fuzz + release + negative;
    std::printf("%d failures\n", failures);
    return failures == 0 ? 0 : 1;
}
