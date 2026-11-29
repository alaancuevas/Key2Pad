#pragma once
#include <string>
#include <vector>
#include <cstdint>

namespace key2pad {

struct KeyboardInfo {
    // Group ID (Container ID GUID string or fallback hardware-id token).
    // Identifies the physical keyboard; frontend passes this back to selectKeyboard().
    std::wstring path;
    std::wstring name;     // Friendly product string (or fallback)
    uint16_t     vid = 0;  // Vendor ID (0 when not HID)
    uint16_t     pid = 0;
    // Device Instance Paths of every node of this physical keyboard (HID collections
    // and their parent USB nodes), in the format HidHideCLI --dev-hide expects.
    std::vector<std::wstring> instancePaths;
};

/**
 * Enumerates connected keyboards through the Raw Input API.
 * Groups nodes (collections, composite children) by Container ID (SetupAPI)
 * into one KeyboardInfo per physical keyboard.
 * Returns an empty vector if there are none or the enumeration fails.
 */
std::vector<KeyboardInfo> EnumerateKeyboards();

/**
 * Resolve a stable group identifier for a given raw-input device path.
 * Strategy:
 *   1. SetupAPI: DEVPKEY_Device_ContainerId (GUID string).
 *   2. Fallback: instance ID hardware fragment (vid_xxxx&pid_yyyy or hw id).
 * Output is lowercase, stable across collections, instances, and reboots.
 * Returns empty string only if path itself is empty/invalid.
 */
std::wstring ResolveDeviceGroupId(const std::wstring& devicePath);

}  // namespace key2pad
