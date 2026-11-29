#include "keyboard_enumerator.h"

#define INITGUID
#include <windows.h>
#include <initguid.h>
#include <devpkey.h>
#include <hidsdi.h>
#include <hidpi.h>
#include <setupapi.h>
#include <algorithm>
#include <cwchar>
#include <unordered_map>

#pragma comment(lib, "hid.lib")
#pragma comment(lib, "setupapi.lib")
#pragma comment(lib, "user32.lib")

namespace key2pad {

namespace {

void ParseVidPid(const std::wstring& path, uint16_t& vid, uint16_t& pid) {
    vid = pid = 0;
    auto vidPos = path.find(L"VID_");
    if (vidPos == std::wstring::npos) vidPos = path.find(L"vid_");
    auto pidPos = path.find(L"PID_");
    if (pidPos == std::wstring::npos) pidPos = path.find(L"pid_");
    if (vidPos != std::wstring::npos && vidPos + 8 <= path.size()) {
        wchar_t* end = nullptr;
        vid = static_cast<uint16_t>(wcstoul(path.c_str() + vidPos + 4, &end, 16));
    }
    if (pidPos != std::wstring::npos && pidPos + 8 <= path.size()) {
        wchar_t* end = nullptr;
        pid = static_cast<uint16_t>(wcstoul(path.c_str() + pidPos + 4, &end, 16));
    }
}

// Parse HID Collection number (lowest = boot keyboard usually).
int ParseCollection(const std::wstring& path) {
    auto colPos = path.find(L"&Col");
    if (colPos == std::wstring::npos) colPos = path.find(L"&col");
    if (colPos == std::wstring::npos) return 0;
    wchar_t* end = nullptr;
    return static_cast<int>(wcstoul(path.c_str() + colPos + 4, &end, 10));
}

std::wstring ToLower(const std::wstring& s) {
    std::wstring out;
    out.reserve(s.size());
    for (wchar_t c : s) out.push_back(static_cast<wchar_t>(towlower(c)));
    return out;
}

// Convert kernel path \??\X to \\?\X (CreateFile / SetupDiOpenDeviceInterface).
std::wstring NormalizeKernelPath(const std::wstring& path) {
    if (path.size() >= 4 && path[0] == L'\\' && path[1] == L'?' &&
        path[2] == L'?' && path[3] == L'\\') {
        std::wstring out = path;
        out[1] = L'\\'; out[2] = L'?'; out[3] = L'\\';
        return out;
    }
    return path;
}

std::wstring GuidToString(const GUID& g) {
    wchar_t buf[64];
    swprintf_s(buf, 64,
        L"{%08lx-%04x-%04x-%02x%02x-%02x%02x%02x%02x%02x%02x}",
        static_cast<unsigned long>(g.Data1),
        static_cast<unsigned>(g.Data2),
        static_cast<unsigned>(g.Data3),
        g.Data4[0], g.Data4[1], g.Data4[2], g.Data4[3],
        g.Data4[4], g.Data4[5], g.Data4[6], g.Data4[7]);
    return buf;
}

bool IsZeroGuid(const GUID& g) {
    static const GUID zero = {0};
    return memcmp(&g, &zero, sizeof(GUID)) == 0;
}

// SetupAPI: query DEVPKEY_Device_ContainerId for the given device interface path.
bool GetDeviceContainerId(const std::wstring& devicePath, GUID& outContainerId) {
    outContainerId = GUID{};
    if (devicePath.empty()) return false;

    std::wstring openPath = NormalizeKernelPath(devicePath);

    HDEVINFO hDevInfo = SetupDiCreateDeviceInfoList(nullptr, nullptr);
    if (hDevInfo == INVALID_HANDLE_VALUE) return false;

    SP_DEVICE_INTERFACE_DATA ifData = {};
    ifData.cbSize = sizeof(ifData);
    if (!SetupDiOpenDeviceInterfaceW(hDevInfo, openPath.c_str(), 0, &ifData)) {
        SetupDiDestroyDeviceInfoList(hDevInfo);
        return false;
    }

    DWORD reqSize = 0;
    SP_DEVINFO_DATA devData = {};
    devData.cbSize = sizeof(devData);

    SetupDiGetDeviceInterfaceDetailW(hDevInfo, &ifData, nullptr, 0, &reqSize, &devData);
    // Expected ERROR_INSUFFICIENT_BUFFER; devData is filled regardless when nonzero reqSize.
    if (reqSize > 0) {
        std::vector<BYTE> detailBuf(reqSize);
        auto detail = reinterpret_cast<PSP_DEVICE_INTERFACE_DETAIL_DATA_W>(detailBuf.data());
        detail->cbSize = sizeof(SP_DEVICE_INTERFACE_DETAIL_DATA_W);
        if (!SetupDiGetDeviceInterfaceDetailW(hDevInfo, &ifData, detail, reqSize, nullptr, &devData)) {
            SetupDiRemoveDeviceInterface(hDevInfo, &ifData);
            SetupDiDestroyDeviceInfoList(hDevInfo);
            return false;
        }
    }

    DEVPROPTYPE propType = 0;
    GUID containerId = {};
    BOOL ok = SetupDiGetDevicePropertyW(
        hDevInfo, &devData, &DEVPKEY_Device_ContainerId,
        &propType, reinterpret_cast<PBYTE>(&containerId), sizeof(containerId),
        nullptr, 0);

    SetupDiRemoveDeviceInterface(hDevInfo, &ifData);
    SetupDiDestroyDeviceInfoList(hDevInfo);

    if (!ok || propType != DEVPROP_TYPE_GUID || IsZeroGuid(containerId)) {
        return false;
    }
    outContainerId = containerId;
    return true;
}

// Hardware-id token fallback when Container ID is unavailable (PS/2, ACPI, etc.).
std::wstring FallbackGroupId(const std::wstring& pathLower) {
    auto vidPos = pathLower.find(L"vid_");
    auto pidPos = pathLower.find(L"pid_", vidPos == std::wstring::npos ? 0 : vidPos);
    if (vidPos != std::wstring::npos && pidPos != std::wstring::npos && pidPos + 8 <= pathLower.size()) {
        return pathLower.substr(vidPos, (pidPos + 8) - vidPos);
    }
    auto firstHash = pathLower.find(L'#');
    if (firstHash == std::wstring::npos) return pathLower;
    auto secondHash = pathLower.find(L'#', firstHash + 1);
    if (secondHash == std::wstring::npos) return pathLower.substr(firstHash + 1);
    return pathLower.substr(firstHash + 1, secondHash - firstHash - 1);
}

std::wstring TryGetProductString(const std::wstring& path) {
    std::wstring openPath = NormalizeKernelPath(path);
    HANDLE h = CreateFileW(
        openPath.c_str(), 0,
        FILE_SHARE_READ | FILE_SHARE_WRITE,
        nullptr, OPEN_EXISTING, 0, nullptr);
    if (h == INVALID_HANDLE_VALUE) return L"";

    wchar_t buf[256] = {0};
    BOOLEAN ok = HidD_GetProductString(h, buf, sizeof(buf));
    CloseHandle(h);
    if (!ok) return L"";

    std::wstring s(buf);
    while (!s.empty() && (s.back() == L' ' || s.back() == L'\0')) s.pop_back();
    return s;
}

// HID-based detection of fake keyboards (macro mice, receivers exposing keyboard endpoints).
// Returns: 1 = real keyboard, 0 = fake/discard, -1 = unknown (caller should fall back to lexical).
int InspectHidKeyboard(HANDLE hDevice) {
    UINT pcbSize = 0;
    if (GetRawInputDeviceInfoW(hDevice, RIDI_PREPARSEDDATA, nullptr, &pcbSize) != 0 || pcbSize == 0) {
        return -1;
    }
    std::vector<BYTE> buf(pcbSize);
    UINT got = GetRawInputDeviceInfoW(hDevice, RIDI_PREPARSEDDATA, buf.data(), &pcbSize);
    if (got == static_cast<UINT>(-1) || got == 0) return -1;

    HIDP_CAPS caps = {};
    if (HidP_GetCaps(reinterpret_cast<PHIDP_PREPARSED_DATA>(buf.data()), &caps) != HIDP_STATUS_SUCCESS) {
        return -1;
    }
    USHORT keyCount = caps.NumberInputButtonCaps;
    if (keyCount == 0) keyCount = caps.NumberInputDataIndices;
    if (keyCount <= 10) return 0;
    return 1;
}

bool LexicalIsFakeKeyboard(const std::wstring& name) {
    if (name.empty()) return false;
    std::wstring lower = ToLower(name);
    static const wchar_t* kBlacklist[] = { L"mouse", L"receiver", L"aura", L"sync", L"hub" };
    for (auto* token : kBlacklist) {
        if (lower.find(token) != std::wstring::npos) return true;
    }
    return false;
}

std::wstring FallbackName(const std::wstring& path, uint16_t vid, uint16_t pid) {
    if (path.find(L"\\\\?\\ACPI") == 0 || path.find(L"\\??\\ACPI") == 0 ||
        path.find(L"\\\\?\\acpi") == 0 || path.find(L"\\??\\acpi") == 0) {
        return L"Internal Keyboard";
    }
    wchar_t buf[64];
    if (vid != 0 || pid != 0) {
        swprintf_s(buf, L"USB Keyboard %04X:%04X", vid, pid);
    } else {
        swprintf_s(buf, L"Keyboard");
    }
    return buf;
}

}  // namespace

// Extract HidHide-compatible Device Instance Path from a Raw Input device name.
// Input:  \\?\HID#VID_xxxx&PID_yyyy&MI_zz#instance#{guid}
// Output: HID\VID_xxxx&PID_yyyy&MI_zz\instance
std::wstring ExtractInstancePath(const std::wstring& rawPath) {
    if (rawPath.empty()) return L"";
    std::wstring s = rawPath;
    // Strip \\?\ or \??\ prefix.
    if (s.size() >= 4 && s[0] == L'\\' &&
        (s[1] == L'\\' || s[1] == L'?') &&
        (s[2] == L'?') && s[3] == L'\\') {
        s.erase(0, 4);
    }
    std::vector<std::wstring> parts;
    size_t pos = 0;
    while (true) {
        size_t next = s.find(L'#', pos);
        if (next == std::wstring::npos) {
            parts.push_back(s.substr(pos));
            break;
        }
        parts.push_back(s.substr(pos, next - pos));
        pos = next + 1;
    }
    if (parts.size() < 2) return L"";
    parts.pop_back();  // discard trailing {GUID}
    std::wstring out;
    for (size_t i = 0; i < parts.size(); ++i) {
        if (i > 0) out.push_back(L'\\');
        out += parts[i];
    }
    return out;
}

std::wstring ResolveDeviceGroupId(const std::wstring& devicePath) {
    if (devicePath.empty()) return L"";
    GUID containerId{};
    if (GetDeviceContainerId(devicePath, containerId)) {
        return ToLower(GuidToString(containerId));
    }
    return FallbackGroupId(ToLower(devicePath));
}

// Resolve the parent (USB\...) instance path of a HID device interface.
// HidHide only filters HIDClass; the child HID\... node belongs to the
// Keyboard class, so we must also isolate the parent USB node.
bool GetDeviceParentInstanceId(const std::wstring& devicePath, std::wstring& outParentId) {
    outParentId.clear();
    if (devicePath.empty()) return false;
    std::wstring openPath = NormalizeKernelPath(devicePath);
    HDEVINFO hDevInfo = SetupDiCreateDeviceInfoList(nullptr, nullptr);
    if (hDevInfo == INVALID_HANDLE_VALUE) return false;

    SP_DEVICE_INTERFACE_DATA ifData = {};
    ifData.cbSize = sizeof(ifData);
    if (!SetupDiOpenDeviceInterfaceW(hDevInfo, openPath.c_str(), 0, &ifData)) {
        SetupDiDestroyDeviceInfoList(hDevInfo);
        return false;
    }

    DWORD reqSize = 0;
    SP_DEVINFO_DATA devData = {};
    devData.cbSize = sizeof(devData);
    SetupDiGetDeviceInterfaceDetailW(hDevInfo, &ifData, nullptr, 0, &reqSize, &devData);
    if (reqSize > 0) {
        std::vector<BYTE> detailBuf(reqSize);
        auto detail = reinterpret_cast<PSP_DEVICE_INTERFACE_DETAIL_DATA_W>(detailBuf.data());
        detail->cbSize = sizeof(SP_DEVICE_INTERFACE_DETAIL_DATA_W);
        if (!SetupDiGetDeviceInterfaceDetailW(hDevInfo, &ifData, detail, reqSize, nullptr, &devData)) {
            SetupDiDestroyDeviceInfoList(hDevInfo);
            return false;
        }
    }

    DEVPROPTYPE propType = 0;
    DWORD propSize = 0;
    SetupDiGetDevicePropertyW(hDevInfo, &devData, &DEVPKEY_Device_Parent, &propType, nullptr, 0, &propSize, 0);

    if (propSize > 0) {
        std::vector<BYTE> propBuf(propSize);
        BOOL ok = SetupDiGetDevicePropertyW(hDevInfo, &devData, &DEVPKEY_Device_Parent, &propType, propBuf.data(), propSize, nullptr, 0);
        if (ok && propType == DEVPROP_TYPE_STRING) {
            outParentId = reinterpret_cast<const wchar_t*>(propBuf.data());
            SetupDiDestroyDeviceInfoList(hDevInfo);
            return true;
        }
    }
    SetupDiDestroyDeviceInfoList(hDevInfo);
    return false;
}

std::vector<KeyboardInfo> EnumerateKeyboards() {
    std::vector<KeyboardInfo> out;

    UINT count = 0;
    if (GetRawInputDeviceList(nullptr, &count, sizeof(RAWINPUTDEVICELIST)) != 0) return out;
    if (count == 0) return out;

    std::vector<RAWINPUTDEVICELIST> list(count);
    UINT got = GetRawInputDeviceList(list.data(), &count, sizeof(RAWINPUTDEVICELIST));
    if (got == static_cast<UINT>(-1)) return out;
    list.resize(got);

    struct Candidate {
        std::wstring groupId;
        std::wstring path;
        std::wstring instancePath;
        std::wstring parentInstancePath;
        std::wstring name;
        uint16_t vid;
        uint16_t pid;
        int collection;
    };
    std::vector<Candidate> cands;
    cands.reserve(list.size());

    for (const auto& dev : list) {
        if (dev.dwType != RIM_TYPEKEYBOARD) continue;

        UINT pathLen = 0;
        GetRawInputDeviceInfoW(dev.hDevice, RIDI_DEVICENAME, nullptr, &pathLen);
        if (pathLen == 0) continue;
        std::wstring path(pathLen, L'\0');
        UINT actualLen = GetRawInputDeviceInfoW(dev.hDevice, RIDI_DEVICENAME, path.data(), &pathLen);
        if (actualLen == static_cast<UINT>(-1)) continue;
        if (!path.empty() && path.back() == L'\0') path.pop_back();

        if (path.find(L"RDP_") != std::wstring::npos) continue;

        Candidate c{};
        c.path = path;
        c.groupId = ResolveDeviceGroupId(path);
        if (c.groupId.empty()) continue;
        c.instancePath = ExtractInstancePath(path);
        GetDeviceParentInstanceId(path, c.parentInstancePath);
        ParseVidPid(path, c.vid, c.pid);
        c.collection = ParseCollection(path);
        c.name = TryGetProductString(path);

        int hidVerdict = InspectHidKeyboard(dev.hDevice);
        if (hidVerdict == 0) continue;
        if (hidVerdict == -1 && LexicalIsFakeKeyboard(c.name)) continue;

        cands.push_back(std::move(c));
    }

    // Sort by groupId, then collection ascending: the first of each group becomes its representative.
    std::sort(cands.begin(), cands.end(), [](const Candidate& a, const Candidate& b) {
        if (a.groupId != b.groupId) return a.groupId < b.groupId;
        return a.collection < b.collection;
    });

    std::unordered_map<std::wstring, size_t> seen;
    for (auto& c : cands) {
        auto it = seen.find(c.groupId);
        if (it == seen.end()) {
            KeyboardInfo info;
            info.path = c.groupId;
            info.vid  = c.vid;
            info.pid  = c.pid;
            info.name = !c.name.empty() ? c.name : FallbackName(c.path, c.vid, c.pid);
            if (!c.instancePath.empty()) info.instancePaths.push_back(c.instancePath);
            if (!c.parentInstancePath.empty()) info.instancePaths.push_back(c.parentInstancePath);
            out.push_back(std::move(info));
            seen[c.groupId] = out.size() - 1;
        } else {
            // Upgrade representative name if a sibling node exposes a real product string.
            KeyboardInfo& existing = out[it->second];
            if (existing.name.rfind(L"USB Keyboard", 0) == 0 && !c.name.empty()) {
                existing.name = c.name;
            }
            if (existing.vid == 0 && c.vid != 0) { existing.vid = c.vid; existing.pid = c.pid; }
            if (!c.instancePath.empty()) existing.instancePaths.push_back(c.instancePath);
            if (!c.parentInstancePath.empty()) existing.instancePaths.push_back(c.parentInstancePath);
        }
    }

    return out;
}

}  // namespace key2pad
