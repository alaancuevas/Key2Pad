#pragma once

// Sends the translator's state to the virtual controller and runs the ramp thread. Header-only
// and free of Windows headers so tests/native/state_pump_test.cpp can run it with fakes.
//
// Send rule: every sender reads the state and sends it while holding sendMutex_, so sends go out
// in the order they were read and the last send always carries the newest state. ViGEmClient is
// not thread-safe, so sendMutex_ is also what serializes the controller.
//
// Lock order: sendMutex_ first, then the translator's own mutex. Nothing sends or notifies while
// holding the translator's mutex.
//
// Translator: Snapshot() -> { state, ramping }, Step(), Reset(). Controller: UpdateState(state).
// Timer: Wait() sleeps one ramp step.

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <mutex>
#include <thread>

namespace key2pad {

template <typename Controller, typename Translator, typename Timer>
class StatePump {
public:
    StatePump(Controller& controller, Translator& translator, Timer& timer)
        : controller_(controller), translator_(translator), timer_(timer) {}

    StatePump(const StatePump&) = delete;
    StatePump& operator=(const StatePump&) = delete;

    // Safety net for an exit without Stop(): it waits at most 200 ms for sendMutex_ (see Stop).
    virtual ~StatePump() { Stop(); }

    void Start() {
        if (thread_.joinable()) return;
        stop_.store(false);
        thread_ = std::thread([this] { Run(); });
    }

    // Idempotent. Takes sendMutex_ only with a timeout: on Windows, a process exit can kill the
    // ramp thread while it holds the lock, and the destructor must not wait for it forever.
    // Holding the lock once after setting stop_ means the thread is either blocked in wait or
    // will see stop_ before it blocks again, so the notify below is not lost.
    void Stop() {
        stop_.store(true);
        if (sendMutex_.try_lock_for(std::chrono::milliseconds(200))) sendMutex_.unlock();
        wake_.notify_all();
        if (thread_.joinable()) thread_.join();
    }

    // Called by the keyboard hook after Translator::ProcessKey.
    virtual void Send() {
        bool ramping;
        {
            std::lock_guard<std::timed_mutex> lock(sendMutex_);
            const auto snap = translator_.Snapshot();
            controller_.UpdateState(snap.state);
            ramping = snap.ramping;
            pending_.store(ramping);
        }
        if (ramping) wake_.notify_one();
    }

    // Used by loadMapping, pause and shutdown: clears the translator and sends the zeroed state as
    // one step, so a key processed in between cannot leave the two out of step.
    void ResetAndZero() {
        std::lock_guard<std::timed_mutex> lock(sendMutex_);
        translator_.Reset();
        controller_.UpdateState(translator_.Snapshot().state);
        pending_.store(false);
    }

protected:
    // Test hook: runs inside the wait predicate, after pending_ and stop_ were read.
    virtual void AfterPredicateRead() {}

    // One ramp step. Called with sendMutex_ held.
    virtual void RampTick(std::unique_lock<std::timed_mutex>& lock) {
        (void)lock;
        translator_.Step();
        const auto snap = translator_.Snapshot();
        controller_.UpdateState(snap.state);
        pending_.store(snap.ramping);
    }

    void Run() {
        std::unique_lock<std::timed_mutex> lock(sendMutex_);
        while (true) {
            wake_.wait(lock, [this] {
                const bool ready = stop_.load() || pending_.load();
                AfterPredicateRead();
                return ready;
            });
            if (stop_.load()) return;
            lock.unlock();
            timer_.Wait();
            lock.lock();
            if (stop_.load()) return;
            RampTick(lock);
        }
    }

    Controller& controller_;
    Translator& translator_;
    Timer& timer_;
    std::timed_mutex sendMutex_;
    std::condition_variable_any wake_;
    std::atomic<bool> stop_{false};
    std::atomic<bool> pending_{false};
    std::thread thread_;
};

} // namespace key2pad
