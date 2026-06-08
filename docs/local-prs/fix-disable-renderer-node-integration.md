# fix-disable-renderer-node-integration

## Branch

`fix-disable-renderer-node-integration`

## Priority

`P0`

## Type

Security hardening

## Problem

The main OpenGameInstaller renderer and startup splash window enabled Electron `nodeIntegration`.
The application renders addon- and network-derived content in the renderer, and direct Node globals
increase the impact of any renderer injection bug.

## Why Chosen

This was chosen because it narrows a high-value attack surface without a broad rewrite. The
frontend already communicates through the preload-exposed `window.electronAPI` bridge, and an audit
did not find direct frontend use of `require`, `process`, or other Node globals.

## Implementation

- Disabled `nodeIntegration` for the main application BrowserWindow.
- Disabled `nodeIntegration` for the startup splash BrowserWindow.
- Preserved `contextIsolation: true` and existing preload scripts.
- Explicitly kept `sandbox: false` because the current Electron/Vite preload output is ESM `.mjs`;
  without that compatibility setting, Electron tries to run it through the sandbox preload path and
  the renderer opens to a blank window.
- Added main-process logging for failed page loads, renderer crashes, and preload failures so future
  blank-window failures have actionable logs.

## Files Changed

- `application/src/electron/main.ts`
- `application/src/electron/startup-runner.ts`
- `docs/local-prs/fix-disable-renderer-node-integration.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
- Result: 0 errors, existing Svelte/CSS warnings unchanged.
- Relaunched the source Electron app with `bun run dev:source` equivalent runner.
- Fresh source-run logs no longer contain the preload failure that occurred during the first
  `nodeIntegration: false` attempt.

## UI Verification

- Used Computer Use to capture the relaunched OpenGameInstaller source window.
- Result: the window rendered the normal `All Games` library view and developer-mode banner instead
  of the blank white window seen before adding `sandbox: false`.
- A deeper automated search interaction was interrupted by manual input detection in the window, so
  verification was limited to launch/render responsiveness and source-run logs.

## Push Status

- Pending first push attempt.

## Risks

- If an unobserved renderer path depended on direct Node globals instead of `window.electronAPI`,
  that path would stop working. The source audit found no such runtime usage in frontend code.
- This does not fully sandbox preload execution. It is still a security improvement because Node is
  removed from page scripts, but full preload sandboxing would require changing the preload bundle
  format or build target.

## Follow-Ups

- Consider adding a startup smoke test that asserts `window.require` is unavailable while
  `window.electronAPI` remains available.
