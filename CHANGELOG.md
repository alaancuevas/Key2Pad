# Changelog

## 2.2.0

### Added

- Smoothness for sticks and triggers: each one can take 150 ms (Smooth) or 300 ms (Very smooth) to reach full instead of jumping there. Instant keeps the 2.1 behavior.
- A smoothed stick turns along its edge when the direction changes, instead of dropping to the center, so going from one key to another keeps the movement going.
- Sticks can take their own time to come back to center after every key is released ("When released", in the Sticks tab).
- Triggers tab with driving settings for LT and RT: release speed, a cap, a start that skips the game's dead zone, and a level key that, held with the trigger's key, takes it to a set percent (half throttle, for example).
- While a key is being assigned, and while the mouse or the focus is on a row, the live test lights up that control and names it.
- Built-in Assetto Corsa and Forza Horizon 4 profiles. The Assetto Corsa one was tested with the Advanced Gamepad Assist mod.

### Changed

- Smoothness is explained behind an info button beside each section, instead of fixed hints.
- Forza Horizon 5 triggers now take 200 ms to reach full. Its profile always had that value; 2.1 did not apply it.
- Rocket League plays as before. Its profile listed a 150 ms trigger ramp that was never applied; it is removed, also in existing installs, and the description no longer mentions ramps.
- The overlay shows a trigger as pressed from 15 % instead of 50 %, so a low level still shows.

### Fixed

- Capturing keys while paused no longer copies the last key into the controls captured before it in the same visit to the editor, and capturing a key in the editor can no longer change the pause key on its own. Both came from 2.1.

### Known limits

- A profile from 2.2 imported into 2.1 plays without any smoothness, because 2.1 does not apply it.

## 2.1.0

### Added

- Profile editor: create, edit and delete profiles, built-in ones included, and duplicate your own. Keys are captured from the keyboard; a key already in use, the pause key and system keys are flagged before saving.
- Live test in the editor: the controller drawing follows the keys you press, without sending anything to the game.
- Deleted profiles go to Settings, Profiles, Deleted profiles, a screen of their own where they can be restored or deleted forever. A deleted built-in profile is no longer reinstalled on the next start.
- The pause key can be changed in Settings to any key the keyboard hook sees. Keys a game also uses, and keys already mapped in profiles, ask for confirmation first.
- Built-in profiles you changed are marked "Modified" and can go back to the original.
- Profiles show when they were created (installed, for built-in ones) and last changed.
- Support replaces Help & Legal in the sidebar: GitHub Sponsors and Ko-fi, plus free ways to help (a star on the repository, a bug report).
- Deleting a profile says it stays in Deleted profiles, with a "View deleted" button that opens that screen with the profile first and marked, so it can be deleted for good. The notice lasts 10 seconds and stays while the pointer or the focus is on it.
- Import and export profiles as .k2p files, each after a confirmation. Exporting asks for the author name (the last one comes filled in). An imported profile is added straight to your list; files from a newer version, damaged files, invalid profiles and files without an author are refused.
- Profiles imported from another author keep their name and details: you can change their keys, but not export or duplicate them. Importing the same profile twice is refused, also while it sits in Deleted profiles. Built-in profiles are neither exported nor duplicated; you change them in place and can go back to the original.

### Changed

- New app icon: a purple key with a D-pad and two buttons, readable down to 16 px.
- Diagonals on a keyboard stick now reach the edge of the circle, like a physical stick, instead of the corner of the square.
- Switching profiles while a key is held no longer leaves a button pressed.
- Profiles are checked more strictly when they are loaded and saved.
- Holding the pause key pauses once instead of toggling on every key repeat, and releasing it no longer reaches the translator.
- The descriptions of A Way Out and Escape Simulator no longer mention mouse features that do not exist.
- The developer tools no longer open in the installed app.
- The tray icon is visible again: it was drawn from an SVG, which Windows tray icons do not load. It now shows the Key2Pad key with a dot, gray when stopped, green when running and yellow when paused, and its tooltip and menu follow the app language. The paused state shows even while the window is hidden.
- Terms of use and the privacy policy moved to Settings, Legal. They now cover shared profiles, the author name and installation identifier an exported profile carries, and the links that open in the browser; the app asks to accept them again once after updating.
- Bug reports from the app prefill the Key2Pad version and the system, no longer the browser user agent.
- Links open in the browser only for github.com and ko-fi.com.
- A built-in profile changed in an older version that this one no longer accepts is kept on disk as it is, instead of being replaced by the original.
- Version 1.x now offers this version as an update and installs it in place, without an activation code.

### Known limits

- The author lock only holds inside Key2Pad as published. The files carry no signature: copying a .k2p file outside the app, editing it by hand or building the app without the check gets around it.
- Your author identity lives in this installation. Reinstalling Key2Pad keeps it, but a new Windows or another computer starts a new one, and profiles you exported before count as someone else's there.
- A new version of a profile you already imported is refused as a duplicate until you delete the old one for good.
- A profile from another author that you deleted for good can be imported again.
- The MSI installer has not been checked for keeping the author identity on uninstall.
- The tray dot tells the state by color alone (besides the tooltip); green and yellow can be hard to tell apart with color blindness. Its ring matches the dark taskbar, so on a light taskbar it shows as a dark outline.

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
