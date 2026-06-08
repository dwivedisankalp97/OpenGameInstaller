# Branch name

fix-search-addon-readiness

# Type of change

Bug fix and frontend state-management improvement.

# Problem or opportunity addressed

Search could return no results when the renderer cached addon state before addons had connected or before capability metadata was available. The previous proof-of-fix refreshed full addon configuration on every search, which worked but repeated unnecessary work in a hot path.

# Summary of implementation

- Added a coalesced addon refresh helper in `App.svelte`.
- Search now uses cached searchable addon state and only refreshes when the cache is not ready or has no searchable addons.
- Addon connection events now refresh cached addon capability metadata.
- `fetchAddonsWithConfigure()` waits briefly for event metadata to settle after configuration.
- Configured addon URLs are normalized to addon IDs before warning about missing configured addons.
- Missing configured addons are warned about without blocking search from connected addons.

# Files changed

- `application/src/frontend/App.svelte`
- `application/src/frontend/lib/config/client.ts`

# Verification performed

- `bunx prettier --write application/src/frontend/App.svelte application/src/frontend/lib/config/client.ts`
- `bun run --filter 'opengameinstaller-gui' typecheck`

# Risks

Search still depends on addon lifecycle events being delivered to the renderer. A disconnected event is not currently wired through the renderer bridge, so stale connected-addon state can persist until the next refresh fallback or restart.

# Follow-up ideas

- Emit and handle addon-disconnected events in the renderer.
- Add integration coverage for startup races where addons connect after the initial renderer mount.
- Add UI affordances that distinguish “no search providers installed” from “search providers are still starting.”
