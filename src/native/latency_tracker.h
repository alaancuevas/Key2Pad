#pragma once

#include <windows.h>
#include <algorithm>
#include <array>
#include <cstdint>
#include <mutex>

namespace key2pad {

/**
 * Measures pipeline processing time using QueryPerformanceCounter.
 * Stores the last 1000 samples in a ring buffer.
 * Computes min, max, avg, p95, p99 on demand.
 */
class LatencyTracker {
public:
    static constexpr size_t kMaxSamples = 1000;

    struct Stats {
        double minUs  = 0.0;  // microseconds
        double maxUs  = 0.0;
        double avgUs  = 0.0;
        double p95Us  = 0.0;
        double p99Us  = 0.0;
        uint32_t count = 0;
    };

    LatencyTracker() {
        QueryPerformanceFrequency(&freq_);
    }

    void RecordStart() {
        QueryPerformanceCounter(&start_);
    }

    void RecordEnd() {
        LARGE_INTEGER end;
        QueryPerformanceCounter(&end);

        double elapsedUs = static_cast<double>(end.QuadPart - start_.QuadPart)
                         * 1000000.0 / static_cast<double>(freq_.QuadPart);

        std::lock_guard lock(mutex_);
        samples_[writeIndex_] = elapsedUs;
        writeIndex_ = (writeIndex_ + 1) % kMaxSamples;
        if (count_ < kMaxSamples) count_++;
    }

    Stats GetStats() const {
        std::lock_guard lock(mutex_);

        if (count_ == 0) return {};

        std::vector<double> sorted(samples_.begin(), samples_.begin() + count_);
        std::sort(sorted.begin(), sorted.end());

        Stats stats{};
        stats.count = count_;
        stats.minUs = sorted.front();
        stats.maxUs = sorted.back();

        double sum = 0.0;
        for (double v : sorted) sum += v;
        stats.avgUs = sum / count_;

        stats.p95Us = sorted[static_cast<size_t>(count_ * 0.95)];
        stats.p99Us = sorted[static_cast<size_t>(count_ * 0.99)];

        return stats;
    }

    void Reset() {
        std::lock_guard lock(mutex_);
        count_ = 0;
        writeIndex_ = 0;
    }

private:
    LARGE_INTEGER freq_{};
    LARGE_INTEGER start_{};
    mutable std::mutex mutex_;
    std::array<double, kMaxSamples> samples_{};
    uint32_t writeIndex_ = 0;
    uint32_t count_ = 0;
};

} // namespace key2pad
