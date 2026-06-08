# fix-addon-source-path-normalization

## Branch

`fix-addon-source-path-normalization`

## Problem

Addon install paths were derived with repeated raw `split(/\/|\\/).pop()` logic. That made
equivalent repository sources produce different addon directories when users supplied `.git`
suffixes, trailing separators, query strings, or fragments. Startup, install, update, and delete
paths also had slightly different local-addon handling.

## Implementation Summary

- Added a shared addon source path helper for local and git-backed addon sources.
- Normalized git addon install names by trimming trailing separators, query/fragment parts, and a
  final `.git` suffix.
- Preserved compatibility with existing legacy `.git` addon directories when that folder already
  exists and the normalized folder does not.
- Updated addon install/start/update/startup/delete code to use the shared helper.

## Files Changed

- `application/src/electron/handlers/handler.addon.ts`
- `application/src/electron/manager/manager.addon-paths.ts`
- `application/src/electron/server/addon-lifecycle.ts`
- `application/src/electron/startup.ts`
- `docs/local-prs/fix-addon-source-path-normalization.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`

## Risks

- Existing installs with unusual query-string-derived folder names may still require manual cleanup,
  but common `.git` suffix legacy folders are preserved.

## Follow-Up Ideas

- Add a small unit test suite for addon source normalization once the repo has a test runner for
  Electron helper modules.
