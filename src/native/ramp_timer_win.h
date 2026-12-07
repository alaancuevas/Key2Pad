#pragma once

// Waits one ramp step (4 ms) for the ramp thread. A high-resolution waitable timer (Windows 10
// 1803 and later) keeps the steps close to 4 ms; without it, sleep_for rounds up to the system
// tick (about 15.6 ms). The ramp reads real elapsed time, so either way it ends on time; only
// the smoothness changes. HighResolution() reports which one is in use.

#include <windows.h>
#include <chrono>
#include <thread>

#ifndef CREATE_WAITABLE_TIMER_HIGH_RESOLUTION
#define CREATE_WAITABLE_TIMER_HIGH_RESOLUTION 0x00000002
#endif

namespace key2pad {

class RampTimer {
public:
    static constexpr int kStepMs = 4;

    RampTimer() {
        handle_ = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,
                                         TIMER_MODIFY_STATE | SYNCHRONIZE);
    }
    ~RampTimer() {
        if (handle_) CloseHandle(handle_);
    }

    RampTimer(const RampTimer&) = delete;
    RampTimer& operator=(const RampTimer&) = delete;

    bool HighResolution() const { return handle_ != nullptr; }

    void Wait() {
        if (handle_) {
            // Negative due time: relative, in 100 ns units.
            LARGE_INTEGER due;
            due.QuadPart = -static_cast<LONGLONG>(kStepMs) * 10000;
            if (SetWaitableTimer(handle_, &due, 0, nullptr, nullptr, FALSE)) {
                WaitForSingleObject(handle_, INFINITE);
                return;
            }
        }
        std::this_thread::sleep_for(std::chrono::milliseconds(kStepMs));
    }

private:
    HANDLE handle_ = nullptr;
};

} // namespace key2pad
