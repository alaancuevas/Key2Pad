<h1><img src="resources/icon-256.png" width="56" height="56" alt="" align="absmiddle"> Key2Pad</h1>

Key2Pad turns your keyboard into a virtual Xbox 360 controller on Windows. Games that only accept a gamepad see a real controller; you play with the keys.

It is free and open source (MIT). No account, no activation, no telemetry.

[Español](README.es.md)

## Download

Get the installer from the [latest release](https://github.com/alaancuevas/Key2Pad/releases/latest) and run it. Windows 10 or 11, 64-bit.

The installer is not code-signed, so Windows SmartScreen shows a warning the first time: choose **More info**, then **Run anyway**.

On first launch a short wizard installs the ViGEmBus driver if it is missing and lets you pick a profile.

## How it works

1. A low-level keyboard hook reads each key press.
2. The key is translated to buttons, triggers or stick directions according to the active profile.
3. The result is sent to a virtual Xbox 360 controller created through [ViGEmBus](https://github.com/nefarius/ViGEmBus).

While the engine is running, key presses go to the controller instead of to Windows. Press **F12** to pause and get your keyboard back; press it again to resume.

Key2Pad ships with 31 profiles: five generic layouts and 26 tuned for specific games. An on-screen overlay shows the controller state while you play.

## Online games and anti-cheat

Key2Pad creates a virtual controller at driver level. Some online games with aggressive anti-cheat (Easy Anti-Cheat, BattlEye, Vanguard) may detect virtual controllers and act on the account. Use it in single-player and local or remote co-op. You use it in online competitive games at your own risk.

## Privacy

Key2Pad does not collect or send anything about you. It connects to two services:

- **GitHub**, to check whether a new version exists and to download it when you ask. You can turn the check off in Settings.
- **The public Steam CDN**, to show game covers in the profile list.

Profiles and settings stay on your computer, under `%APPDATA%\Key2Pad`.

## Known limitations

- **Windows only.** The keyboard hook and the virtual controller driver are Windows components.
- **The driver is no longer maintained.** ViGEmBus was retired by its author in 2023. A future Windows update could break it and there would be no upstream fix.
- **The whole keyboard is captured while the engine runs.** Keys that are not part of the profile are not passed through. Pause with F12 to type.
- **The pause key is fixed to F12.**
- **Sticks are digital.** A key moves the stick fully in one direction. Dead zone, curve and trigger ramp fields exist in the profile format but the engine does not use them yet.
- **Xbox 360 only.** Other controller types in the profile format are not implemented.
- **Profiles cannot be edited in the app yet.** A profile editor is planned for the next version.

## Build from source

Requirements: Windows 10 or 11, Node.js 22, Visual Studio 2022 Build Tools with the "Desktop development with C++" workload, and CMake.

```powershell
git clone https://github.com/alaancuevas/Key2Pad.git
cd Key2Pad
npm ci
npm run fetch-drivers   # downloads the ViGEmBus and HidHide installers, hash-checked
npm run build:vigem     # builds vendor/ViGEmClient into a static library
npm run build:native    # builds the C++ addon against Electron's headers
npm run dev             # runs the app
```

To produce the installer: `npm run build`, then `npm run dist -- --publish never`. The result is in `release/`. `scripts/build-electron.ps1` runs every step in order.

Checks that run on any platform:

```bash
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm test
```

## Project layout

| Path | What it is |
|---|---|
| `src/native/` | C++ addon: keyboard hook, key-to-gamepad translation, ViGEm client |
| `src/main/` | Electron main process: IPC, profiles, drivers, updater, overlay window |
| `src/preload/` | The API exposed to the windows |
| `src/renderer/` | React interface and overlay |
| `src/shared/` | Types shared by the processes |
| `vendor/ViGEmClient/` | ViGEm client SDK (MIT) |
| `tests/` | Unit tests |
| `e2e/` | Launch test |

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
