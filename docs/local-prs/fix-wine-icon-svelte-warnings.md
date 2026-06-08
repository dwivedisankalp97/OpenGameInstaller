# fix-wine-icon-svelte-warnings

## Branch

`fix-wine-icon-svelte-warnings`

## Problem

`WineIcon.svelte` embedded an Inkscape-generated SVG directly in Svelte markup. Svelte interpreted
namespace-style metadata attributes such as `inkscape:*`, `sodipodi:*`, and `rdf:*` as ambiguous
directive-like attributes, creating a large block of typecheck warnings.

## Implementation Summary

- Preserved the existing SVG asset.
- Rendered the bundled static SVG through a `String.raw` template and `{@html}` so Svelte no
  longer parses the historical Inkscape metadata as component markup.

## Files Changed

- `application/src/frontend/Icons/WineIcon.svelte`
- `docs/local-prs/fix-wine-icon-svelte-warnings.md`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
- Warning count dropped from 394 to 358 with 0 errors.

## Risks

- `{@html}` should not be used for user-provided content. In this case the source is a static
  bundled SVG literal, so the risk is contained.

## Follow-Up Ideas

- Convert remaining SVG assets to cleaned Svelte-friendly markup when they are actively used.
- Configure CSS tooling so `svelte-check` understands Tailwind `@reference` and `@apply` rules.
