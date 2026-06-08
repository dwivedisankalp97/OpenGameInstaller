# fix-restrict-relative-fs-ipc-paths

## Status

- Branch: `fix-restrict-relative-fs-ipc-paths`
- Base: `local-main-all-improvements`
- Priority: P1 security hardening
- Push Status: Ready to push. First push attempt timed out.

## Summary

Renderer filesystem IPC accepts both absolute user-selected paths and app-relative paths like `./config/option/general.json`.
The app-relative path handling previously joined `./...` paths against the app directory without checking whether `..` segments escaped that directory.

This change centralizes app-relative path resolution and rejects any `./` or `.\\` path that resolves outside the app directory. Absolute paths are preserved so download folders, game folders, archive paths, and dialog-selected paths keep working.

## Files

- `application/src/electron/handlers/handler.fs.ts`

## Verification

- `bun run --filter 'opengameinstaller-gui' typecheck`
  - Passed with the existing Svelte/Tailwind warning set.
- `bun run --cwd application build`
  - Passed with the existing Svelte warnings.

## Notes

- This is intentionally scoped to app-relative IPC paths. The broader renderer filesystem API still supports absolute paths because core installer workflows depend on user-selected locations outside the app directory.
