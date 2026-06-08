# chore-source-dev-workflow

## Branch

`chore-source-dev-workflow`

## Problem

Testing Windows installer builds during rapid iteration mixed source changes with installed
application state, updater state, installed addon state, and patched `app.asar` artifacts. That
made addon failures harder to reason about and left the repo with local runtime data in `git
status`.

## Implementation Summary

- Added `bun run dev:source` for launching OpenGameInstaller from source with a repo-local
  runtime directory.
- Added `bun run patch:installed` for the earlier installed-app patch workflow, with backup,
  relaunch, redirected logs, and addon-server verification.
- Ignored `.ogi-dev/`, the default isolated source runtime directory.

## Files Changed

- `.gitignore`
- `package.json`
- `scripts/dev-source.ps1`
- `scripts/patch-installed.ps1`
- `docs/local-prs/chore-source-dev-workflow.md`

## Verification

- PowerShell parser check for `scripts/dev-source.ps1`.
- PowerShell parser check for `scripts/patch-installed.ps1`.
- `git diff --check`.

## Risks

- `scripts/patch-installed.ps1` is Windows-specific and assumes the standard user-level
  installer path unless `-InstallDir` is provided.
- `scripts/dev-source.ps1` launches a long-running Electron dev process, so it is best used
  directly in a developer terminal rather than inside a one-shot CI command.

## Follow-Up Ideas

- Add documentation for installing and testing addons inside `.ogi-dev`.
- Consider adding a non-interactive smoke test that starts the addon server without launching
  the full Electron renderer.
