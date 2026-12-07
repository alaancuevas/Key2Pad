// Checks state_pump.h with a fake controller and a fake translator built on ramp_math.h.
// Build: c++ -std=c++17 -pthread -I src/native tests/native/state_pump_test.cpp
//
// The order and lost-wakeup tests each run a defective variant that must fail in every round:
// that is what shows the tests can see the defect they guard against.

#include <atomic>
#include <chrono>
#include <cstdio>
#include <mutex>
#include <thread>
#include <vector>

#include "ramp_math.h"
#include "state_pump.h"

using namespace std::chrono_literals;
using Clock = std::chrono::steady_clock;

namespace {

// How long a crossing point waits for the other thread. With the correct rule it always runs
// out; with a defective one the other thread arrives at once. The margin keeps a slow scheduler
// from making a defective variant pass by accident.
constexpr std::chrono::milliseconds kCrossMs{300};

double NowMs() {
    return std::chrono::duration<double, std::milli>(Clock::now().time_since_epoch()).count();
}

// Waits until pred() holds or the timeout passes; returns pred().
template <typename Pred>
bool WaitFor(Pred pred, std::chrono::milliseconds timeout) {
    const auto end = Clock::now() + timeout;
    while (!pred()) {
        if (Clock::now() >= end) return pred();
        std::this_thread::sleep_for(1ms);
    }
    return true;
}

struct Snap {
    long state;
    bool ramping;
};

// One axis: a held key aims at 32767 over 150 ms; releasing drops to 0.
struct FakeTranslator {
    std::mutex mutex;
    key2pad::RampAxis axis;
    double rampMs = 150.0;

    // Crossing point for the order test: inside Snapshot, after the copy and without the mutex,
    // once armed, the first call from a thread other than crossThread waits up to kCrossMs for otherSent.
    std::atomic<bool> crossArmed{false};
    std::atomic<bool> crossEntered{false};
    std::atomic<bool> otherSent{false};
    std::thread::id crossThread;

    void ProcessKey(bool down) {
        std::lock_guard<std::mutex> lock(mutex);
        key2pad::RampSetTarget(axis, down ? 32767.0 : 0.0, rampMs, NowMs());
    }
    void Step() {
        std::lock_guard<std::mutex> lock(mutex);
        key2pad::RampStep(axis, NowMs());
    }
    void Reset() {
        std::lock_guard<std::mutex> lock(mutex);
        axis = key2pad::RampAxis{};
    }
    Snap Snapshot() {
        Snap snap;
        {
            std::lock_guard<std::mutex> lock(mutex);
            snap = Snap{key2pad::RampEmit(axis), axis.ramping};
        }
        if (crossArmed.load() && std::this_thread::get_id() != crossThread) {
            crossArmed.store(false);
            crossEntered.store(true);
            WaitFor([this] { return otherSent.load(); }, kCrossMs);
        }
        return snap;
    }
    // Reads ramping without passing the crossing point.
    bool Ramping() {
        std::lock_guard<std::mutex> lock(mutex);
        return axis.ramping;
    }
};

struct FakeController {
    std::mutex mutex;
    std::vector<long> sent;
    void UpdateState(long state) {
        std::lock_guard<std::mutex> lock(mutex);
        sent.push_back(state);
    }
    size_t Count() {
        std::lock_guard<std::mutex> lock(mutex);
        return sent.size();
    }
    long Last() {
        std::lock_guard<std::mutex> lock(mutex);
        return sent.empty() ? -1 : sent.back();
    }
};

struct FakeTimer {
    void Wait() { std::this_thread::sleep_for(1ms); }
};

using Pump = key2pad::StatePump<FakeController, FakeTranslator, FakeTimer>;

enum class Variant { Correct, ReadOutsideLock, PendingWithoutLock };

// The pump under test, with the two defective senders used as negative controls.
class TestPump : public Pump {
public:
    TestPump(FakeController& c, FakeTranslator& t, FakeTimer& timer, Variant variant)
        : Pump(c, t, timer), variant_(variant) {}
    // Stop here, while the overrides below still exist.
    ~TestPump() override { Stop(); }

    // Lost-wakeup test: holds the first predicate evaluation until the hook has sent (up to kCrossMs).
    std::atomic<bool> predicateArmed{false};
    std::atomic<bool> predicateEntered{false};
    std::atomic<bool> hookSent{false};

    void Send() override {
        if (variant_ == Variant::Correct) {
            Pump::Send();
        } else if (variant_ == Variant::ReadOutsideLock) {
            const auto snap = translator_.Snapshot();
            std::lock_guard<std::timed_mutex> lock(sendMutex_);
            controller_.UpdateState(snap.state);
            pending_.store(snap.ramping);
            if (snap.ramping) wake_.notify_one();
        } else {
            // Raises pending and notifies before taking the lock, so the notify can land while the
            // ramp thread sits between reading the predicate and blocking.
            const auto snap = translator_.Snapshot();
            pending_.store(snap.ramping);
            if (snap.ramping) wake_.notify_one();
            std::lock_guard<std::timed_mutex> lock(sendMutex_);
            controller_.UpdateState(snap.state);
        }
    }

protected:
    void AfterPredicateRead() override {
        if (!predicateArmed.exchange(false)) return;
        predicateEntered.store(true);
        WaitFor([this] { return hookSent.load(); }, kCrossMs);
    }

    // The defective variant reads outside the lock and decides whether to keep going from a fresh
    // reading after the send, which is how a naive ramp thread would do it. That second reading
    // skips the crossing point: stopping there, after the send, would hide the defect.
    void RampTick(std::unique_lock<std::timed_mutex>& lock) override {
        if (variant_ != Variant::ReadOutsideLock) {
            Pump::RampTick(lock);
            return;
        }
        lock.unlock();
        translator_.Step();
        const auto snap = translator_.Snapshot();
        lock.lock();
        controller_.UpdateState(snap.state);
        pending_.store(translator_.Ramping());
    }

private:
    Variant variant_;
};

int g_failures = 0;

void Check(bool ok, const char* what) {
    if (!ok) {
        ++g_failures;
        std::fprintf(stderr, "FAIL %s\n", what);
    }
}

// Release while the ramp thread is between reading and sending. Returns true when the last send
// equals the translator's final state once everything settles.
bool OrderRound(Variant variant) {
    FakeController controller;
    FakeTranslator translator;
    FakeTimer timer;
    // A long ramp, so it is still running when the crossing is armed.
    translator.rampMs = 1000.0;
    TestPump pump(controller, translator, timer, variant);
    translator.crossThread = std::this_thread::get_id();
    pump.Start();

    translator.ProcessKey(true);
    pump.Send();
    if (!WaitFor([&] { return controller.Last() > 0; }, 500ms)) return false;

    translator.crossArmed.store(true);
    if (!WaitFor([&] { return translator.crossEntered.load(); }, 500ms)) return false;
    translator.ProcessKey(false);
    pump.Send();
    translator.otherSent.store(true);

    std::this_thread::sleep_for(100ms);
    const long last = controller.Last();
    const long final = translator.Snapshot().state;
    pump.Stop();
    return last == final && final == 0;
}

// A key arrives while the ramp thread is evaluating its wait predicate. Returns true when the
// thread still wakes up and ramps.
bool WakeupRound(Variant variant) {
    FakeController controller;
    FakeTranslator translator;
    FakeTimer timer;
    TestPump pump(controller, translator, timer, variant);
    pump.predicateArmed.store(true);
    pump.Start();
    if (!WaitFor([&] { return pump.predicateEntered.load(); }, 500ms)) return false;

    translator.ProcessKey(true);
    pump.Send();
    pump.hookSent.store(true);

    const bool ramped = WaitFor([&] { return controller.Last() > 0; }, 500ms);
    pump.Stop();
    return ramped;
}

void TestOrder() {
    constexpr int kRounds = 10;
    int correct = 0;
    int defective = 0;
    for (int i = 0; i < kRounds; ++i) {
        if (OrderRound(Variant::Correct)) ++correct;
        if (!OrderRound(Variant::ReadOutsideLock)) ++defective;
    }
    std::printf("order: correct %d/%d, read-outside-lock failed %d/%d\n", correct, kRounds, defective, kRounds);
    Check(correct == kRounds, "order: the send rule must leave the final state last in every round");
    Check(defective == kRounds, "order: reading outside the lock must fail in every round");
}

void TestWakeup() {
    constexpr int kRounds = 10;
    int correct = 0;
    int defective = 0;
    for (int i = 0; i < kRounds; ++i) {
        if (WakeupRound(Variant::Correct)) ++correct;
        if (!WakeupRound(Variant::PendingWithoutLock)) ++defective;
    }
    std::printf("wakeup: correct %d/%d, pending-without-lock failed %d/%d\n", correct, kRounds, defective, kRounds);
    Check(correct == kRounds, "wakeup: the thread must wake up in every round");
    Check(defective == kRounds, "wakeup: writing pending without the lock must lose the wakeup in every round");
}

void TestStop() {
    FakeController controller;
    FakeTranslator translator;
    translator.rampMs = 1000.0;
    FakeTimer timer;
    {
        TestPump pump(controller, translator, timer, Variant::Correct);
        pump.Start();
        translator.ProcessKey(true);
        pump.Send();
        Check(WaitFor([&] { return controller.Count() > 3; }, 500ms), "stop: the ramp sends while running");
        pump.Stop();
        const size_t afterStop = controller.Count();
        std::this_thread::sleep_for(50ms);
        Check(controller.Count() == afterStop, "stop: nothing is sent after Stop returns");
        pump.Stop();

        // Start again, then leave the scope without Stop: the destructor joins the thread.
        pump.Start();
        pump.Send();
    }
    std::printf("stop: done\n");
}

void TestIdle() {
    FakeController controller;
    FakeTranslator translator;
    translator.rampMs = 0.0;
    FakeTimer timer;
    TestPump pump(controller, translator, timer, Variant::Correct);
    pump.Start();

    pump.ResetAndZero();
    translator.ProcessKey(true);
    pump.Send();
    translator.ProcessKey(false);
    pump.Send();
    std::this_thread::sleep_for(200ms);
    Check(controller.Count() == 3, "idle: with no ramp the thread sends nothing");
    Check(controller.Last() == 0, "idle: the last send is the released state");
    pump.Stop();
    std::printf("idle: %zu sends\n", controller.Count());
}

} // namespace

int main() {
    TestOrder();
    TestWakeup();
    TestStop();
    TestIdle();
    std::printf("%d failures\n", g_failures);
    return g_failures == 0 ? 0 : 1;
}
