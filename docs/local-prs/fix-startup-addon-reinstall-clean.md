# fix-startup-addon-reinstall-clean

## Branch

`fix-startup-addon-reinstall-clean`

## Problem

The startup restore path can detect that addon dependencies need reinstalling after an app update,
because update backup/restore intentionally skips `node_modules`. It removed `installation.log`
and reran setup, but did not force a clean dependency tree first. If a partial or corrupted
`node_modules` directory survived, setup could run over the broken tree and preserve the same
runtime crash.

## Implementation Summary

- Changed startup addon dependency reinstall to call `Addon.install({ cleanDependencies: true })`.
- This reuses the addon manager's dependency cleanup guard, so only addons whose setup scripts
  actually run dependency installers have their `node_modules` cleaned.

## Files Changed

- `application/src/electron/startup.ts`
- `docs/local-prs/fix-startup-addon-reinstall-clean.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`

## Risks

- Addons with very slow dependency installs will pay that setup cost after update restore, but this
  path is already specifically for dependency reinstallation.

## Follow-Up Ideas

- Add an addon setup smoke test fixture that simulates an incomplete `node_modules` directory and
  verifies startup repair removes it before setup.
