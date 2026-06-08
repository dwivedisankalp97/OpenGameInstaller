# fix-sanitize-store-description-html

## Branch

`fix-sanitize-store-description-html`

## Priority

`P0`

## Type

Security-sensitive correctness fix

## Problem

`StorePage.svelte` rendered `gameData.description` with `{@html}`. Store descriptions can come from
external services or addons, and the Electron renderer currently runs with Node integration enabled.
Rendering unsanitized HTML in that context creates an avoidable script/markup injection risk.

## Why Chosen

This was chosen over lower-impact warning cleanup because it touches a real user-facing and
security-sensitive boundary: externally sourced content rendered in the desktop app. The project
already includes `sanitize-html`, so the fix can be small and targeted without adding dependencies.

## Implementation

- Sanitized store description HTML before rendering.
- Preserved common rich-description markup such as headings, images, figures, lists, and links.
- Restricted URL schemes for links and media to safe external schemes.
- Added safe defaults for external links and lazy-loaded images.

## Files Changed

- `application/src/frontend/components/StorePage.svelte`
- `docs/local-prs/fix-sanitize-store-description-html.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
- Result: 0 errors, existing Svelte/CSS warnings unchanged.

## Push Status

- Pending first push attempt.

## Risks

- Some unusual store-description markup may be stripped if it relies on unsupported tags,
  attributes, inline styles, embeds, or custom protocols.

## Follow-Ups

- Consider disabling renderer Node integration where feasible.
- Add a regression test around malicious description HTML once frontend component tests exist.
