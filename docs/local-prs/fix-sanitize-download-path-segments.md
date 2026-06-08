# fix-sanitize-download-path-segments

## Branch

- `fix-sanitize-download-path-segments`

## Priority

- P1

## Type

- Download correctness and path safety

## Problem

Several download services built local filesystem paths by concatenating addon-provided game names or filenames directly into `getDownloadPath() + '/' + ...`. Direct downloads and AllDebrid had local sanitizers, but torrent, Real-Debrid, Premiumize, TorBox, request placeholders, empty downloads, and restart paths still had raw path segments.

That can break downloads on Windows when names contain invalid characters, and path separators or `..` segments can escape the intended per-game folder.

## Why Chosen

Download path construction is part of the app's core workflow and feeds directly into extraction and setup. Bad local paths can cause failed downloads, failed extraction, misplaced files, or confusing retry state after the user has already waited for a download.

## Implementation

- Added shared `sanitizePathSegment` helper for download path segments.
- Preserved original display metadata; sanitization is applied at filesystem path boundaries instead of rewriting visible game names.
- Replaced duplicated DirectService and AllDebrid sanitizers with the shared helper.
- Sanitized game folder names and archive/file basenames in:
  - direct downloads
  - torrent and magnet downloads
  - Real-Debrid downloads
  - Premiumize downloads
  - TorBox downloads
  - request placeholder entries
  - empty downloads that skip directly to setup
  - paused/restarted downloads
- Ensured safe `downloadPath` assignments cannot be overwritten by addon-provided result fields in the touched service objects.

## Files Changed

- `application/src/frontend/lib/downloads/path.ts`
- `application/src/frontend/lib/downloads/lifecycle.ts`
- `application/src/frontend/lib/downloads/services/BaseService.ts`
- `application/src/frontend/lib/downloads/services/DirectService.ts`
- `application/src/frontend/lib/downloads/services/AllDebridService.ts`
- `application/src/frontend/lib/downloads/services/TorrentService.ts`
- `application/src/frontend/lib/downloads/services/RealDebridService.ts`
- `application/src/frontend/lib/downloads/services/PremiumizeService.ts`
- `application/src/frontend/lib/downloads/services/TorboxService.ts`
- `application/src/frontend/lib/downloads/services/RequestService.ts`
- `application/src/frontend/lib/downloads/services/EmptyService.ts`
- `application/src/frontend/lib/downloads/restart.ts`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
  - Passed with the existing 358 Svelte/Tailwind warnings.
- `bun run --cwd application build`
  - Passed with the existing Svelte warnings.
- Path sanitizer smoke test
  - Passed: `path-sanitizer-smoke: ok`.
- Targeted scan for raw `getDownloadPath()` path concatenation in download services
  - Remaining matches use sanitized variables or `sanitizePathSegment(...)`.

## UI Verification

- No visual UI changes were made.
- Full service download flows were not replayed because they require external download/debrid accounts and live addon results.

## Push Status

- Initial branch commit pushed to `origin/fix-sanitize-download-path-segments`.
- Final local PR-note status correction is ready to push; its push approval timed out before the command ran, so it was not retried.

## Risks

- Existing paused downloads with an already-persisted unsafe absolute file path still resume that exact file path to preserve continuity.
- Filename sanitization may slightly alter the on-disk archive filename when an addon provides characters that Windows rejects or path-like names.

## Follow-ups

- Consider storing both display name and safe filesystem name explicitly in download state to make the distinction clearer.
- Consider adding unit tests around download path construction once the app has a frontend test harness.
