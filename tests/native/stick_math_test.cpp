// Checks StickTarget against tests/fixtures/stick-cases.txt, the table the TypeScript mirror
// also reads. Build: c++ -std=c++17 -I src/native tests/native/stick_math_test.cpp
// Run from the repository root, or pass the table's path as the first argument.

#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

#include "stick_math.h"

int main(int argc, char** argv) {
    const char* path = argc > 1 ? argv[1] : "tests/fixtures/stick-cases.txt";
    std::ifstream file(path);
    if (!file) {
        std::fprintf(stderr, "cannot open %s\n", path);
        return 2;
    }

    int cases = 0;
    int failures = 0;
    std::string line;
    while (std::getline(file, line)) {
        if (line.empty() || line[0] == '#') continue;
        std::istringstream row(line);
        int up, down, left, right, x, y;
        double travel;
        if (!(row >> up >> down >> left >> right >> travel >> x >> y)) {
            std::fprintf(stderr, "bad row: %s\n", line.c_str());
            return 2;
        }
        const key2pad::StickAxes got = key2pad::StickTarget(up == 1, down == 1, left == 1, right == 1, travel);
        ++cases;
        if (got.x != x || got.y != y) {
            ++failures;
            std::fprintf(stderr, "FAIL %s -> (%d, %d)\n", line.c_str(), got.x, got.y);
        }
    }

    if (cases == 0) {
        std::fprintf(stderr, "no cases read\n");
        return 2;
    }
    std::printf("%d cases, %d failures\n", cases, failures);
    return failures == 0 ? 0 : 1;
}
