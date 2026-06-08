# fix-restrict-renderer-file-navigation

## Branch

`fix-restrict-renderer-file-navigation`

## Priority

`P0`

## Type

Security hardening

## Problem

The main Electron window blocked remote navigations, but allowed any `file:` URL. Because the
renderer has access to the privileged preload bridge, navigating the app window to an arbitrary
local HTML file would expose app APIs to content outside OpenGameInstaller's packaged UI.

## Why Chosen

This builds directly on the renderer hardening work. Removing Node globals from page scripts is
useful, but the preload bridge still needs a strict trust boundary. Navigation should stay inside
the dev server during development or inside app-owned packaged files in production.

## Implementation

- Added an allowlist helper for renderer navigations.
- Allowed `http://localhost:8080` only while running in development.
- Allowed `file:` navigations only under the app's `public` and `out/renderer` directories.
- Blocked malformed URLs, remote URLs, and arbitrary local files.

## Files Changed

- `application/src/electron/main.ts`
- `docs/local-prs/fix-restrict-renderer-file-navigation.md`

## Verification

- `bunx prettier --write application/src/electron/main.ts docs/local-prs/fix-restrict-renderer-file-navigation.md`
- `bun run --cwd application typecheck`
  - Passed with existing Svelte/Tailwind warnings.
- `bun run --cwd application build`
  - Passed and produced `out/main`, `out/preload`, and `out/renderer`.

## UI Verification

- Attempted `bun run --cwd application preview`.
- Preview could not open an Electron window because the fresh D: dependency install left Electron's
  binary marker missing after a separate native install-script failure. Running Electron's installer
  directly returned success, but `require('electron')` still reported "Electron failed to install
  correctly".
- Windows app automation did not find an OpenGameInstaller/Electron window after preview launch.
- This preview failure is tracked as a separate P0 install reliability issue; the branch was still
  verified with typecheck and production build.

## Push Status

- Ready to push.
- `git push origin fix-restrict-renderer-file-navigation` was requested with a 10-second timeout,
  but the local approval reviewer rejected the external push before the command executed. No retry
  was attempted.

## Risks

- If a legitimate app-owned page is loaded from another packaged directory, it would now be blocked.
  The current startup flow uses `public/splash.html`, and the main renderer uses
  `out/renderer/index.html` in production or `http://localhost:8080` in development.

## Follow-Ups

- Consider applying a similar explicit allowlist to any future secondary windows before they expose
  preload APIs.
