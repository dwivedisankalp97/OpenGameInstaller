# fix-addon-startup-repair-false-errors

## Branch

`fix-addon-startup-repair-false-errors`

## Priority

`P1`

## Type

User-facing startup bug

## Problem

Startup setup repair could show error notifications for an addon that still loaded successfully
afterward. The repair path emitted both `Error running setup scripts...` and
`An error occurred when setting up...`, even when the addon had a previous install that could still
start.

## Why Chosen

False startup errors train users to ignore real failures and make addon health look worse than it
is. The report was visible in the normal notification UI and affected a configured community addon.

## Implementation

- Added an `Addon.hasExistingInstall()` helper based on `installation.log`.
- Added `notifyOnFailure` control to setup install/repair so automatic startup repair can suppress
  repair-failure toasts when a previous install exists.
- Updated startup addon launch to fall back to starting the existing install if automatic repair
  fails for an already-installed addon.
- Removed the duplicate outer setup-error notification from startup launch for this fallback path;
  fresh setup failures still stop startup and keep the setup-script error notification.

## Files Changed

- `application/src/electron/handlers/handler.addon.ts`
- `application/src/electron/manager/manager.addon.ts`
- `docs/local-prs/fix-addon-startup-repair-false-errors.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck` passed with existing Svelte warnings.
- `bun run --cwd application build` passed with existing Svelte warnings.

## UI Verification

- Exact notification reproduction was not run because it would require mutating the user's installed
  addon repair state. The changed startup branch was verified by typecheck/build; manual code-path
  review confirms existing installs now fall back to runtime start instead of emitting setup-error
  notifications immediately.

## Push Status

- Ready to push. First push attempt timed out.

## Risks

- If a repair fails because dependencies are genuinely broken, startup now attempts the existing
  install once before surfacing the runtime failure. That should produce a more accurate addon
  start/connect error instead of an early setup error.

## Follow-Ups

- Store structured setup repair state separately from `installation.log` so the UI can distinguish
  repair warnings from fatal setup failures.
