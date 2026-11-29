#pragma once

#include "translator_engine.h"
#include <ViGEm/Client.h>

namespace key2pad {

/**
 * Manages the ViGEmBus virtual Xbox 360 gamepad.
 * Uses ViGEmClient to create, connect, update and destroy
 * the virtual controller device.
 */
class VirtualController {
public:
    VirtualController() = default;
    ~VirtualController();

    VirtualController(const VirtualController&) = delete;
    VirtualController& operator=(const VirtualController&) = delete;

    bool Connect();
    void Disconnect();
    bool IsConnected() const { return connected_; }

    bool UpdateState(const GamepadState& state);

    VIGEM_ERROR GetLastError() const { return lastError_; }

private:
    bool connected_ = false;
    PVIGEM_CLIENT client_ = nullptr;
    PVIGEM_TARGET target_ = nullptr;
    VIGEM_ERROR lastError_ = VIGEM_ERROR_NONE;
};

} // namespace key2pad
