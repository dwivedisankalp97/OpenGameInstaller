# fix-frontend-addon-id-normalization

## Branch

`fix-frontend-addon-id-normalization`

## Priority

`P1`

## Type of Change

User-facing correctness fix

## Problem or Opportunity Addressed

The Electron addon installer now normalizes git addon install folders by trimming trailing
separators, query/fragment suffixes, and a final `.git`. The frontend config helper still derived
configured addon IDs with raw path splitting. That could make a configured source like
`https://host/example-addon.git` appear missing even though the connected addon ID is
`example-addon`.

## Why This Was Chosen

Addon install/startup correctness has been the highest-impact failure area observed locally. This
fix keeps the renderer's configured-addon bookkeeping aligned with the backend path normalization,
avoiding false missing-addon warnings and stale setup/search state for common git URL variants.

## Summary of Implementation

- Normalized configured addon IDs in the frontend config helper.
- Matched the backend behavior for local paths, trailing slashes, query/fragment suffixes, and
  `.git` suffixes.

## Files Changed

- `application/src/frontend/lib/config/client.ts`
- `docs/local-prs/fix-frontend-addon-id-normalization.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`

## Push Status

- Pending. Branch has not been pushed yet.

## Risks

- Local addon paths ending in a literal `.git` folder will now report the ID without `.git`, matching
  the backend's normalized install naming for git sources.

## Follow-Up Ideas

- Move shared addon-source normalization into a package that can be reused by both Electron and the
  renderer without duplicating logic across runtime boundaries.
