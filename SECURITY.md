# Security

## Reporting a vulnerability

Please report vulnerabilities privately through **Security > Report a vulnerability** on the [GitHub repository](https://github.com/alaancuevas/Key2Pad/security/advisories/new). Do not open a public issue for them.

Include the Key2Pad version, your Windows version and the steps to reproduce.

Only the latest release receives fixes.

## What Key2Pad does on your machine

Knowing this helps to judge a report:

- It installs a global low-level keyboard hook while the engine is running, and removes it when the engine stops. Key presses are translated and sent to the virtual controller; they are not stored or sent anywhere.
- It runs elevated commands, after a Windows UAC prompt, only to install the ViGEmBus and HidHide drivers and to hide or unhide a keyboard through HidHide.
- The driver installers bundled with a release are the official ones; the build downloads them and checks their SHA-256 (`scripts/fetch-drivers.mjs`).
- Windows run sandboxed, with context isolation and without Node integration. They talk to the main process only through the API in `src/preload/`.
- Network access is limited to GitHub (update check and download) and the Steam CDN (game covers).

## Not a vulnerability

- Anti-cheat systems detecting the virtual controller.
- The installer not being code-signed.
