param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Programs\ogi-updater\update",
  [string]$SearchQuery = "portal",
  [switch]$SkipBuild,
  [switch]$SkipPackageBuild,
  [switch]$NoLaunch,
  [switch]$NoVerify,
  [switch]$NoRedirect
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Require-Path([string]$Path, [string]$Description) {
  if (-not (Test-Path -LiteralPath $Path)) {
    throw "$Description not found: $Path"
  }
}

function Run-Native([string]$File, [string[]]$Arguments) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
  }
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$appDir = Join-Path $repoRoot "application"
$appOut = Join-Path $appDir "out"
$installedExe = Join-Path $InstallDir "OpenGameInstaller.exe"
$resourcesDir = Join-Path $InstallDir "resources"
$installedAsar = Join-Path $resourcesDir "app.asar"

Require-Path $appDir "Application source directory"
Require-Path $installedExe "Installed OpenGameInstaller executable"
Require-Path $installedAsar "Installed app.asar"

if (-not $SkipBuild) {
  if (-not $SkipPackageBuild) {
    Step "Building workspace packages"
    Push-Location $repoRoot
    try {
      Run-Native "bun" @("run", "--filter", "./packages/*", "build")
    } finally {
      Pop-Location
    }
  }

  Step "Building Electron app output"
  Push-Location $appDir
  try {
    Run-Native "bun" @("run", "build")
  } finally {
    Pop-Location
  }
}

Require-Path $appOut "Application build output"

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$tmpRoot = Join-Path $env:TEMP "ogi-asar-patch-$stamp"
$newAsar = Join-Path $env:TEMP "ogi-app-$stamp.asar"
$backupAsar = Join-Path $resourcesDir "app.asar.backup-$stamp"

Step "Extracting installed app.asar"
New-Item -ItemType Directory -Path $tmpRoot | Out-Null
Push-Location $repoRoot
try {
  Run-Native "bunx" @("asar", "extract", $installedAsar, $tmpRoot)
} finally {
  Pop-Location
}

Step "Overlaying patched app files"
$tmpOut = Join-Path $tmpRoot "out"
if (Test-Path -LiteralPath $tmpOut) {
  Remove-Item -LiteralPath $tmpOut -Recurse -Force
}
Copy-Item -LiteralPath $appOut -Destination $tmpOut -Recurse -Force

$sourcePublic = Join-Path $appDir "public"
$tmpPublic = Join-Path $tmpRoot "public"
if (Test-Path -LiteralPath $sourcePublic) {
  if (Test-Path -LiteralPath $tmpPublic) {
    Remove-Item -LiteralPath $tmpPublic -Recurse -Force
  }
  Copy-Item -LiteralPath $sourcePublic -Destination $tmpPublic -Recurse -Force
}

$sourcePackageJson = Join-Path $appDir "package.json"
if (Test-Path -LiteralPath $sourcePackageJson) {
  Copy-Item -LiteralPath $sourcePackageJson -Destination (Join-Path $tmpRoot "package.json") -Force
}

Step "Packing patched app.asar"
Push-Location $repoRoot
try {
  Run-Native "bunx" @("asar", "pack", $tmpRoot, $newAsar)
} finally {
  Pop-Location
}

Step "Backing up installed app.asar"
Copy-Item -LiteralPath $installedAsar -Destination $backupAsar -Force
Write-Host "Backup: $backupAsar"

Step "Stopping running OpenGameInstaller processes"
Get-Process -Name OpenGameInstaller -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

Step "Installing patched app.asar"
Copy-Item -LiteralPath $newAsar -Destination $installedAsar -Force

if (-not $NoLaunch) {
  Step "Launching patched OpenGameInstaller"
  if ($NoRedirect) {
    Start-Process -FilePath $installedExe
  } else {
    $logDir = Join-Path $InstallDir "logs"
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    $stdoutLog = Join-Path $logDir "patch-installed.out.log"
    $stderrLog = Join-Path $logDir "patch-installed.err.log"
    Start-Process `
      -FilePath $installedExe `
      -RedirectStandardOutput $stdoutLog `
      -RedirectStandardError $stderrLog
    Write-Host "stdout: $stdoutLog"
    Write-Host "stderr: $stderrLog"
  }
}

if (-not $NoVerify) {
  Step "Verifying local addon server"
  Push-Location $repoRoot
  try {
    $searchQueryJson = $SearchQuery | ConvertTo-Json -Compress
    $js = @'
import { Connection } from '@ogi-sdk/client-kit';
const searchQuery = __SEARCH_QUERY_JSON__;
const c = new Connection({ url: 'ws://127.0.0.1:7654' });
const addons = await c.request('query-connected-addons', { type: 'addons' });
console.log(JSON.stringify(addons.args.addons.map((a) => ({
  id: a.id,
  hasLibrarySearch: a.eventsAvailable?.includes('library-search') === true,
})), null, 2));
const steam = addons.args.addons.find((a) => a.id === 'steam-integration');
if (!steam?.eventsAvailable?.includes('library-search')) {
  throw new Error('steam-integration library-search not available');
}
const results = await c.addon('steam-integration').librarySearch(searchQuery);
if (!Array.isArray(results)) {
  throw new Error(`steam-integration returned ${typeof results} instead of an array`);
}
console.log(`"${searchQuery}" results: ${results.length}`);
if (Array.isArray(results)) {
  console.log(JSON.stringify(results.slice(0, 3), null, 2));
}
c.close();
'@.Replace("__SEARCH_QUERY_JSON__", $searchQueryJson)
    $deadline = (Get-Date).AddSeconds(45)
    while ($true) {
      try {
        Run-Native "bun" @("-e", $js)
        break
      } catch {
        if ((Get-Date) -ge $deadline) {
          throw
        }
        Write-Host "Addon server not ready yet; retrying..."
        Start-Sleep -Seconds 2
      }
    }
  } finally {
    Pop-Location
  }
}

Step "Done"
Write-Host "Patched app.asar: $installedAsar"
Write-Host "Backup app.asar:  $backupAsar"
