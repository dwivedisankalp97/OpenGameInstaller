# fix-addon-search-timeouts

## Branch

`fix-addon-search-timeouts`

## Priority

`P1`

## Type

User-facing reliability fix

## Problem

Addon search calls in the global search UI, store source list, update source modal, and per-game
task list could wait forever if one addon hung without resolving or rejecting. In those cases, the
affected UI stayed in a loading/searching state even if other addons were healthy.

## Why Chosen

This was chosen because addon instability is a realistic runtime condition, especially while
testing local addons. A single slow or wedged addon should not make search, downloads, updates, or
task discovery look broken for the whole app.

## Implementation

- Added a reusable frontend `withTimeout()` helper.
- Applied a 30-second timeout to addon-backed search calls.
- Kept existing per-addon error handling so timed-out addons are removed from loading state.
- Fixed the Play page task search to await the real search promises instead of already-mutated
  result slots.

## Files Changed

- `application/src/frontend/lib/core/promise.ts`
- `application/src/frontend/utils.ts`
- `application/src/frontend/App.svelte`
- `application/src/frontend/components/StorePage.svelte`
- `application/src/frontend/components/built/UpdateAppModal.svelte`
- `application/src/frontend/components/PlayPage.svelte`
- `docs/local-prs/fix-addon-search-timeouts.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
- Result: 0 errors, existing Svelte/CSS warnings unchanged.

## UI Verification

- Source Electron app was already running from the repository.
- Used Computer Use to capture the OpenGameInstaller window.
- Entered `portal` in the global search field.
- Result: UI rendered Steam Catalog results, including `Portal`, `Portal 2`, and `Portal Knights`;
  search did not freeze or stay stuck in the library view.

## Push Status

- Pending first push attempt.

## Risks

- A legitimately very slow addon search may be treated as failed after 30 seconds. That is preferred
  over an indefinite spinner, but the timeout may need to become configurable if addons commonly
  exceed this window.

## Follow-Ups

- Consider surfacing per-addon timeout notifications in advanced/debug UI if users need more
  visibility into slow addons.
