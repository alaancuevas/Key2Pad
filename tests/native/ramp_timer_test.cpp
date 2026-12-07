// Windows only: measures the real ramp timer for 2 s. Fails when the high-resolution timer cannot
// be created, or when the 95th percentile of the step interval is above 6 ms. The maximum is
// reported but does not decide: a shared CI runner can stall now and then.
// Build (Developer Command Prompt): cl /std:c++17 /EHsc /I src\native tests\native\ramp_timer_test.cpp

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <vector>

#include "ramp_timer_win.h"

int main() {
    key2pad::RampTimer timer;
    if (!timer.HighResolution()) {
        std::fprintf(stderr, "FAIL high-resolution waitable timer could not be created\n");
        return 1;
    }

    using Clock = std::chrono::steady_clock;
    std::vector<double> intervals;
    auto last = Clock::now();
    const auto end = last + std::chrono::seconds(2);
    while (Clock::now() < end) {
        timer.Wait();
        const auto now = Clock::now();
        intervals.push_back(std::chrono::duration<double, std::milli>(now - last).count());
        last = now;
    }

    std::sort(intervals.begin(), intervals.end());
    const double p50 = intervals[intervals.size() / 2];
    const double p95 = intervals[(intervals.size() * 95) / 100];
    const double max = intervals.back();
    std::printf("%zu steps, p50 %.2f ms, p95 %.2f ms, max %.2f ms\n", intervals.size(), p50, p95, max);
    if (p95 > 6.0) {
        std::fprintf(stderr, "FAIL p95 %.2f ms is above 6 ms\n", p95);
        return 1;
    }
    return 0;
}
