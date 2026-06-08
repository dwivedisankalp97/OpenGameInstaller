# fix-reproducible-dependency-setup

## Branch

`fix-reproducible-dependency-setup`

## Priority

`P0`

## Type

Install reliability

## Problem

Fresh dependency setup was fragile on Windows. A OneDrive-backed checkout produced placeholder
package directories, Bun reused damaged package cache entries, and the local Node 24 runtime broke
the native `node-datachannel` install path before Electron finished installing its binary.

## Why Chosen

Install failures block every other verification path. The project already needs Bun, Electron, and
native modules, so clones should fail fast with actionable guidance before package managers leave a
half-installed tree behind.

## Implementation

- Added root toolchain metadata for Bun 1.3.14 and Node 22.x.
- Added `.nvmrc` and `.node-version` for common version managers.
- Added `bun run setup:check` for Windows-friendly preflight checks.
- Added `bun run setup:install` for guarded installs, clean reinstall support, Windows copyfile
  backend use, and Electron resolution verification.
- Added a root `readme-local-windows.md` with the exact Windows/nvm setup sequence.
- Linked the Windows development setup guide from the README.
- Fixed Electron preview/dev resource path resolution so `app.getAppPath()` pointing at
  `application/out/main` no longer breaks splash or renderer file loads.
- Fixed `electron-vite preview` handoff so preview loads the built renderer instead of trying to
  connect to the dev server after the splash screen.

## Files Changed

- `.node-version`
- `.nvmrc`
- `README.md`
- `application/src/electron/main.ts`
- `application/src/electron/manager/manager.paths.ts`
- `application/src/electron/startup-runner.ts`
- `docs/local-prs/fix-reproducible-dependency-setup.md`
- `package.json`
- `readme-local-windows.md`
- `scripts/check-dev-environment.ps1`
- `scripts/install-dev-dependencies.ps1`

## Verification

- `bun run setup:check` passed.
- `bun run setup:install` passed.
- `bun run setup:install -- -Clean` passed outside the sandboxed runner after native package
  cleanup and Electron binary repair.
- `bun run --cwd application typecheck` passed with existing Svelte warnings.
- `bun run --cwd application build` passed with existing Svelte warnings.
- `bun run typecheck` passed with existing Svelte warnings.

## UI Verification

- `bun run --cwd application preview` launched the app, swapped from splash to the built renderer,
  and rendered the Community Addons onboarding screen instead of a blank white window.

## Push Status

- Pushed to `origin/fix-reproducible-dependency-setup`.

## Risks

- The preflight intentionally rejects Node versions outside 22.x for local app development. Package
  publishing workflows may still use other Node versions, but this branch does not alter CI/CD.
- Developers using a different local Node version successfully would need to bypass the helper and
  run Bun directly.

## Follow-Ups

- Consider a dev container or Nix dev shell that installs Node 22 and Bun 1.3.14 automatically.
- Prefer WSL2 Ubuntu for day-to-day dependency work when possible, while keeping native Windows
  smoke tests for Electron preview, packaging, and Windows-specific paths.
