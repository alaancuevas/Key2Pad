#include "virtual_controller.h"

namespace key2pad {

VirtualController::~VirtualController() {
    Disconnect();
}

bool VirtualController::Connect() {
    if (connected_) return true;

    client_ = vigem_alloc();
    if (!client_) {
        return false;
    }

    lastError_ = vigem_connect(client_);
    if (!VIGEM_SUCCESS(lastError_)) {
        vigem_free(client_);
        client_ = nullptr;
        return false;
    }

    target_ = vigem_target_x360_alloc();
    if (!target_) {
        vigem_disconnect(client_);
        vigem_free(client_);
        client_ = nullptr;
        return false;
    }

    lastError_ = vigem_target_add(client_, target_);
    if (!VIGEM_SUCCESS(lastError_)) {
        vigem_target_free(target_);
        target_ = nullptr;
        vigem_disconnect(client_);
        vigem_free(client_);
        client_ = nullptr;
        return false;
    }

    connected_ = true;
    return true;
}

void VirtualController::Disconnect() {
    if (!connected_) return;

    if (target_ && client_) {
        // Release every input first so a game does not keep the last state held.
        XUSB_REPORT reset = {};
        vigem_target_x360_update(client_, target_, reset);

        vigem_target_remove(client_, target_);
        vigem_target_free(target_);
        target_ = nullptr;
    }

    if (client_) {
        vigem_disconnect(client_);
        vigem_free(client_);
        client_ = nullptr;
    }

    connected_ = false;
}

bool VirtualController::UpdateState(const GamepadState& state) {
    if (!connected_ || !client_ || !target_) return false;

    XUSB_REPORT report = {};
    report.wButtons = state.buttons;
    report.bLeftTrigger = state.leftTrigger;
    report.bRightTrigger = state.rightTrigger;
    report.sThumbLX = state.leftStickX;
    report.sThumbLY = state.leftStickY;
    report.sThumbRX = state.rightStickX;
    report.sThumbRY = state.rightStickY;

    lastError_ = vigem_target_x360_update(client_, target_, report);
    return VIGEM_SUCCESS(lastError_);
}

} // namespace key2pad
