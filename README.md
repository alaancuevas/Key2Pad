<h1><img src="resources/icon-256.png" width="56" height="56" alt="" align="absmiddle"> Key2Pad</h1>

Key2Pad turns your keyboard into a virtual Xbox 360 controller on Windows. Games that only accept a gamepad see a real controller; you play with the keys.

It is free and open source (MIT). No account, no activation, no telemetry.

[Español](README.es.md)

<p>
  <img src="docs/screenshots/profiles.png" width="49%" alt="Profiles screen with Import, New profile and the edit, duplicate, export and delete actions on a profile card">
  <img src="docs/screenshots/editor.png" width="49%" alt="Profile editor waiting for a key on the B button, with the controller test on the right">
</p>
<p align="center">
  <img src="docs/screenshots/triggers.gif" width="80%" alt="Animation of the Triggers tab in the Assetto Corsa profile: W presses the right trigger in and lets it out very smoothly, then LCtrl becomes the level key and LCtrl + W holds the trigger at 50 %">
</p>

## Your own profiles

- **Create** a profile from scratch, or change a built-in one in place.
- **Map any key**: pick a button, a D-pad or stick direction, or a trigger, and press the key you want. Keys already in use, the pause key and system keys are flagged before you save.
- **Test before you play**: the controller drawing follows the keys you press, without sending anything to the game.
- **Share profiles** as `.k2p` files with your author name. Whoever imports one can change its keys, but not its name, and cannot export it again.
- **Change the built-in profiles too**: they show "Modified" and can go back to the original. Deleted profiles wait in Settings until you restore them or delete them for good.
- **Choose your pause key** in Settings. F12 is the default.

## Smooth sticks and triggers

- **Ease in instead of jumping**: each stick and trigger can take 150 ms (Smooth) or 300 ms (Very smooth) to reach full. Instant keeps the old behavior.
- **Sticks keep moving**: a smoothed stick turns along its edge when you switch to a neighboring direction, instead of dropping to the center. Any stick can also take its own time to come back to center (When released).
- **Driving settings for LT and RT**: release speed, a cap, a start that skips the game's dead zone, and a level key that takes the trigger to a set percent while you hold it (half throttle, for example).
- **Built-in Assetto Corsa and Forza Horizon 4 profiles**, tuned for keyboard driving. The Assetto Corsa one was tested with the Advanced Gamepad Assist mod.

## Download

Get the installer from the [latest release](https://github.com/alaancuevas/Key2Pad/releases/latest) and run it. Windows 10 or 11, 64-bit.

The installer is not code-signed, so Windows SmartScreen shows a warning the first time: choose **More info**, then **Run anyway**.

On first launch a short wizard installs the ViGEmBus driver if it is missing and lets you pick a profile.

## How it works

1. A low-level keyboard hook reads each key press.
2. The key is translated to buttons, triggers or stick directions according to the active profile.
3. The result is sent to a virtual Xbox 360 controller created through [ViGEmBus](https://github.com/nefarius/ViGEmBus).

While the engine is running, key presses go to the controller instead of to Windows. Press the pause key (**F12** unless you changed it) to get your keyboard back; press it again to resume.

Key2Pad ships with 33 profiles: five generic layouts and 28 tuned for specific games. An on-screen overlay shows the controller state while you play.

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
- **The whole keyboard is captured while the engine runs.** Keys that are not part of the profile are not passed through. Pause to type.
- **Sticks move by keys, not by pressure.** A key pushes the stick in one direction up to its reach, at once or over the smoothing time. Dead zone and curve fields exist in the profile format but the engine does not use them yet.
- **Xbox 360 only.** Other controller types in the profile format are not implemented.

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
| `docs/screenshots/` | Images used in this README |

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
