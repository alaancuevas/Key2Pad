// Checks ramp_math.h against tests/fixtures/ramp-cases.txt and tests/fixtures/ramp-fuzz.txt, the
// tables the TypeScript mirror also reads. Build: c++ -std=c++17 -I src/native tests/native/ramp_math_test.cpp
// Run from the repository root. The first argument, if given, replaces only the path of
// ramp-cases.txt. With --golden it prints the fuzz table instead of checking it.

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>

#include "ramp_math.h"

namespace {

int Table(const char* path, int& checksOut) {
    std::ifstream file(path);
    if (!file) {
        std::fprintf(stderr, "cannot open %s\n", path);
        return -1;
    }

    key2pad::RampAxis axis;
    key2pad::RampShape shape;
    double rampMs = 0.0;
    int cases = 0;
    int checks = 0;
    int failures = 0;
    int lineNo = 0;
    std::string line;
    while (std::getline(file, line)) {
        ++lineNo;
        if (line.empty() || line[0] == '#') continue;
        std::istringstream row(line);
        std::string op;
        row >> op;
        bool ok = true;
        if (op == "ramp") {
            ok = static_cast<bool>(row >> rampMs);
            axis = key2pad::RampAxis{};
            shape = key2pad::RampShape{};
            std::string option;
            double value;
            while (ok && row >> option) {
                ok = static_cast<bool>(row >> value);
                if (option == "scale") shape.scale = value;
                else if (option == "release") shape.releaseMs = value;
                else if (option == "floor") shape.floor = value;
                else ok = false;
            }
            ++cases;
        } else if (op == "target") {
            double target, now;
            ok = static_cast<bool>(row >> target >> now);
            if (ok) key2pad::RampSetTarget(axis, target, rampMs, now, shape);
        } else if (op == "step") {
            double now;
            ok = static_cast<bool>(row >> now);
            if (ok) key2pad::RampStep(axis, now);
        } else if (op == "run") {
            double from, to, every;
            ok = static_cast<bool>(row >> from >> to >> every) && every > 0;
            for (double now = from; ok && now <= to; now += every) key2pad::RampStep(axis, now);
        } else if (op == "expect") {
            long emitted;
            int ramping;
            ok = static_cast<bool>(row >> emitted >> ramping);
            if (ok) {
                ++checks;
                const long got = key2pad::RampEmit(axis);
                if (got != emitted || axis.ramping != (ramping == 1)) {
                    ++failures;
                    std::fprintf(stderr, "FAIL line %d: %s -> %ld %d\n", lineNo, line.c_str(), got,
                                 axis.ramping ? 1 : 0);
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
    std::printf("%d cases, %d checks, %d failures\n", cases, checks, failures);
    checksOut = checks;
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

constexpr int kFuzzRuns = 1000;

struct FuzzResult {
    long sum;
    uint32_t hash;
};

// One trigger with random settings, its key and its level key toggled at random times, stepped
// every 4 ms like the timer. Sums and hashes the emitted values.
FuzzResult FuzzOne(int run) {
    Rng rng{static_cast<uint32_t>(4242 + run)};
    const double ramps[] = {0.0, 150.0, 300.0};
    const uint32_t pickRamp = rng.Next() % 4;
    const double rampMs = pickRamp < 3 ? ramps[pickRamp] : static_cast<double>(rng.Next() % 5001);
    const uint32_t pickRelease = rng.Next() % 4;
    const double releaseMs = pickRelease < 3 ? ramps[pickRelease] : static_cast<double>(rng.Next() % 5001);
    const double maxValue = 0.5 + static_cast<double>(rng.Next() % 11) * 0.05;
    const double startValue = static_cast<double>(rng.Next() % 7) * 0.05;
    const double levelValue = 0.2 + static_cast<double>(rng.Next() % 17) * 0.05;
    const key2pad::RampShape shape{key2pad::kTriggerScale, releaseMs, key2pad::kTriggerScale * startValue};

    double eventAt[64];
    int eventKey[64];
    int events = 0;
    double t = 0.0;
    while (events < 64) {
        t += static_cast<double>(rng.Next() % 120);
        if (t > 1500.0) break;
        eventAt[events] = t;
        eventKey[events] = static_cast<int>(rng.Next() % 3 == 0);
        ++events;
    }

    key2pad::RampAxis axis;
    bool keyDown = false;
    bool levelDown = false;
    int next = 0;
    FuzzResult result{0, 2166136261u};
    for (double now = 0.0; now <= 2000.0; now += 4.0) {
        while (next < events && eventAt[next] <= now) {
            if (eventKey[next] == 1) levelDown = !levelDown;
            else keyDown = !keyDown;
            const double target = key2pad::TriggerTarget(keyDown, levelDown, maxValue, levelValue);
            key2pad::RampSetTarget(axis, target, rampMs, eventAt[next], shape);
            ++next;
        }
        key2pad::RampStep(axis, now);
        const long emitted = key2pad::RampEmit(axis);
        result.sum += emitted;
        result.hash = (result.hash ^ static_cast<uint32_t>(emitted)) * 16777619u;
    }
    return result;
}

int Fuzz(const char* path, bool golden) {
    std::ifstream file;
    if (!golden) {
        file.open(path);
        if (!file) {
            std::fprintf(stderr, "cannot open %s\n", path);
            return -1;
        }
    } else {
        std::printf("# Trigger fuzz shared by tests/native/ramp_math_test.cpp and tests/ramp-math.test.ts.\n");
        std::printf("# Generated with: ramp_math_test --golden (xorshift32 seeded 4242 + run). Exact on both sides.\n");
        std::printf("# Columns: run sum hash.\n");
    }
    int failures = 0;
    std::string line;
    for (int run = 0; run < kFuzzRuns; ++run) {
        const FuzzResult got = FuzzOne(run);
        if (golden) {
            std::printf("%d %ld %u\n", run, got.sum, got.hash);
            continue;
        }
        do {
            if (!std::getline(file, line)) {
                std::fprintf(stderr, "fuzz table ends at run %d\n", run);
                return -1;
            }
        } while (line.empty() || line[0] == '#');
        std::istringstream row(line);
        int r;
        long sum;
        uint32_t hash;
        if (!(row >> r >> sum >> hash) || r != run) {
            std::fprintf(stderr, "bad fuzz row: %s\n", line.c_str());
            return -1;
        }
        if (sum != got.sum || hash != got.hash) {
            ++failures;
            if (failures <= 10) std::fprintf(stderr, "FAIL fuzz run %d: %ld %u\n", run, got.sum, got.hash);
        }
    }
    if (!golden) std::printf("fuzz: %d runs, %d failures\n", kFuzzRuns, failures);
    return failures;
}

} // namespace

int main(int argc, char** argv) {
    if (argc > 1 && std::strcmp(argv[1], "--golden") == 0) return Fuzz(nullptr, true) == 0 ? 0 : 1;
    const char* path = argc > 1 ? argv[1] : "tests/fixtures/ramp-cases.txt";
    int checks = 0;
    const int table = Table(path, checks);
    const int fuzz = Fuzz("tests/fixtures/ramp-fuzz.txt", false);
    if (table < 0 || fuzz < 0 || checks == 0) return 2;
    return table + fuzz == 0 ? 0 : 1;
}
