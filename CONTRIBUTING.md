# Contributing

Bug reports, profiles for more games and code changes are welcome.

## Reporting a bug

Open an [issue](https://github.com/alaancuevas/Key2Pad/issues) with your Windows version, the Key2Pad version (shown in Settings), the profile you were using and the steps that lead to the problem. **Help > Report on GitHub** in the app fills in most of that.

## Changing code

1. Fork the repository and create a branch.
2. Follow [Build from source](README.md#build-from-source). The checks below run on any platform; the engine itself only runs on Windows.
3. Before opening a pull request, run:

   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

4. Keep pull requests small and focused on one change. Describe what changes for the user.

Conventions: code, identifiers and comments in English; commit subjects in the form `type(scope): summary` (`feat`, `fix`, `docs`, `test`, `build`, `chore`).

Changes to `src/native/` cannot be verified by the automated checks beyond compiling. Say in the pull request how you tested them on a real machine.

## Adding a profile

Factory profiles live in `src/main/services/default-profiles.ts`. A new profile must pass `tests/profile-validate.test.ts`: no key used twice, no Windows system keys, values in range.
