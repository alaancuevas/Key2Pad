# Changelog

## 2.0.0

Key2Pad is now free and open source under the MIT License.

### Changed

- No activation: the engine starts without a license key or an account.
- The Google sign-in and the license backend are gone. The app no longer talks to any server of its own.
- Fonts are bundled with the app instead of being requested from Google Fonts.
- Terms and privacy texts rewritten for the MIT License.
- Releases are published in [alaancuevas/Key2Pad](https://github.com/alaancuevas/Key2Pad). Version 1.x looked for updates in a different repository, so it will not offer this version: download it from the releases page.

### Removed

- Code obfuscation in release builds.
- Leftovers of 1.x on your machine (stored license key, account session, the `key2pad://` link handler) are deleted on first start.

### For developers

- The source code, the build steps and the tests are public.
- Driver installers are downloaded from their official releases and verified by hash instead of being stored in the repository.
- Type checking, linting and unit tests run on Windows and macOS on every push; the Windows job also builds the installer.

## 1.0.1

- Security fixes and stability improvements.

## 1.0.0

- First release.
