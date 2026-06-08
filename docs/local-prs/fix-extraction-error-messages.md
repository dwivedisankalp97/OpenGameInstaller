# fix-extraction-error-messages

## Branch

- `fix-extraction-error-messages`

## Priority

- P1

## Type

- User-facing installer workflow bug

## Problem

After a game download finished, archive extraction could fail with a generic `Failed to extract` message. Retrying the failed setup could later replace that message with `[Object Object]`, leaving the user without an actionable failure reason.

## Why Chosen

This affects the main download-to-install path after the expensive part of the workflow has already completed. It also hides the real root cause from the user and from future debugging.

## Implementation

- Fixed Windows 7-Zip invocation in `ogi-addon` to pass the output directory as `-o<path>`, which is the argument shape 7-Zip expects.
- Captured extraction process stdout/stderr and exit code so failures include useful detail instead of only `Failed to extract file`.
- Made ZIP IPC extraction reject with a real error and setup log entry instead of returning `null`.
- Added a frontend `normalizeErrorMessage` helper and routed download, setup, failed setup, and retry errors through it.
- Persisted failed setup errors as strings, including legacy failed setup JSON that may already contain object-shaped errors.
- Marked failed RAR extraction downloads as `error`, matching ZIP extraction behavior.

## Files Changed

- `packages/ogi-addon/src/extraction.ts`
- `application/src/electron/handlers/handler.fs.ts`
- `application/src/frontend/lib/core/errors.ts`
- `application/src/frontend/lib/setup/extraction.ts`
- `application/src/frontend/lib/setup/setup.ts`
- `application/src/frontend/lib/recovery/failedSetups.ts`
- `application/src/frontend/managers/DownloadManager.svelte`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
  - Passed with the existing 358 Svelte/Tailwind warnings.
- `bun run --filter 'ogi-addon' typecheck`
  - Passed.
- `bun run --filter 'ogi-addon' build`
  - Passed with the existing mixed exports warning and regenerated the existing addon-server proxy file.
- `bun run --cwd application build`
  - Passed with the existing Svelte warnings.
- Local ZIP extraction smoke test through `packages/ogi-addon/build/extraction.mjs` and installed 7-Zip
  - Passed: `extract-smoke: ok`.

## UI Verification

- Exact full game download/debrid extraction failure replay was not run because it requires a real failing archive/download service state.
- The user-visible error path was verified through typecheck/build and a real local extraction smoke test. Error rendering is now fed normalized strings instead of raw objects.

## Push Status

- Ready to push.

## Risks

- Failure messages may now include tool output. The output is capped to the last 4000 characters, but archive tool output can still include local paths.
- ZIP extraction now rejects on failure instead of returning `null`; callers in the download and retry paths now handle that explicitly.

## Follow-ups

- Consider a small automated unit test for `normalizeErrorMessage`.
- Consider surfacing a dedicated dependency check for 7-Zip in the Windows setup script if archive extraction remains a common failure point.
