# Branch name

fix-addon-setup-health-checks

# Type of change

Bug fix, diagnostics, and setup robustness.

# Problem or opportunity addressed

Addon setup was treated as successful forever once `installation.log` existed. If a package manager left a broken `node_modules` tree behind, OGI skipped setup on later starts/updates and only surfaced the addon as disconnected or crashed. Crash logs also stored only a coarse exit code, which made automatic repair difficult.

# Summary of implementation

- Added addon setup health checks that detect missing setup logs, missing dependency folders, and module-resolution crash logs.
- Added automatic setup repair before starting configured addons when setup health is bad.
- Made repair runs remove `node_modules` before rerunning dependency setup so package managers cannot reuse half-installed package folders.
- Captured addon stdout/stderr into `run-crash.log` for nonzero exits and no-connect startup failures.
- Added Windows `bun install --backend=copyfile` defaults for addon setup scripts unless an addon already specifies a backend.
- Made addon update runs clean dependency installs after real updates or when setup health checks fail.

# Files changed

- `application/src/electron/manager/manager.addon.ts`
- `application/src/electron/handlers/handler.addon.ts`
- `packages/executor/lib/addon.ts`

# Verification performed

- `bun run --filter '@ogi-sdk/executor' build`
- `bun run --filter '@ogi-sdk/executor' typecheck`
- `bun run --filter 'opengameinstaller-gui' typecheck`

# Risks

Repairing a broken addon setup can take longer because dependency folders are deleted before setup is rerun. Addons with setup scripts that depend on preserving local files inside `node_modules` would lose those files, but that is already outside normal package-manager behavior.

# Follow-up ideas

- Add a dedicated “Repair addon setup” UI action.
- Store setup health state separately from `installation.log`.
- Add structured addon setup logs with failure categories.
- Consider moving addon runtime data out of OneDrive-backed directories by default on Windows.
