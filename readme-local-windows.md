# Local Windows Development Setup

These steps set up OpenGameInstaller for local development on Windows.

## 1. Use A Normal Local Folder

Do not clone or run this repo inside OneDrive, Dropbox, or another synced folder. Bun, Electron, and
native packages can end up with incomplete placeholder dependency folders there.

Use a plain local path, for example:

```powershell
D:\opengameinstaller-src
```

## 2. Remove MSI Node.js If It Owns `node`

Open a new PowerShell window and check:

```powershell
where.exe node
node --version
```

If `node` comes from `C:\Program Files\nodejs`, uninstall that MSI-managed Node.js first:

```powershell
winget uninstall --id OpenJS.NodeJS.22 --exact
```

If winget reports MSI error `1618`, another installer is still running. Wait for it to finish, then
retry the uninstall.

## 3. Install nvm-windows

```powershell
winget install --id CoreyButler.NVMforWindows --exact
```

Close and reopen PowerShell after installing nvm-windows so PATH picks up `%NVM_HOME%` and
`%NVM_SYMLINK%`.

## 4. Install And Use Node 22

```powershell
nvm install 22.22.3
nvm use 22.22.3
node --version
```

Expected:

```text
v22.22.3
```

## 5. Install Bun 1.3.14

Install Bun if needed, then verify:

```powershell
bun --version
```

Expected:

```text
1.3.14
```

## 6. Install Repo Dependencies

From the repository root:

```powershell
bun run setup:check
bun run setup:install
```

For a damaged or partial dependency tree:

```powershell
bun pm cache rm
bun run setup:install -- -Clean
```

The setup helper checks the repo path and tool versions, installs package files, fetches the
node-datachannel prebuilt binary, repairs Electron if needed, and verifies Electron resolves.

## 7. Verify The App

```powershell
bun run --cwd application typecheck
bun run --cwd application build
```

To run from source with isolated local OGI runtime data:

```powershell
bun run dev:source
```

## Notes

- WSL2 Ubuntu is a good daily development option if Windows dependency cleanup keeps getting in the
  way. Clone into the Linux filesystem, such as `~/src/opengameinstaller-src`, not under `/mnt/c` or
  OneDrive. Keep native Windows available for smoke-testing Electron preview, packaging, and
  Windows-specific paths.
- Use a fresh terminal after installing or switching Node versions with nvm-windows.
- Keep the repo outside synced folders.
- If Electron reports that it failed to install correctly, run `bun run setup:install -- -Clean`.
- If Bun says `node_modules` is corrupted, remove `node_modules` through
  `bun run setup:install -- -Clean` rather than manually mixing package-manager states.
