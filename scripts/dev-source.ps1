param(
  [string]$RuntimeDir,
  [switch]$NoStopInstalled,
  [switch]$SkipPackageBuild
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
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

if (-not $RuntimeDir) {
  $RuntimeDir = Join-Path $repoRoot ".ogi-dev"
}

$RuntimeDir = [System.IO.Path]::GetFullPath($RuntimeDir)
New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $RuntimeDir "config\option") -Force |
  Out-Null
New-Item -ItemType Directory -Path (Join-Path $RuntimeDir "addons") -Force |
  Out-Null
New-Item -ItemType Directory -Path (Join-Path $RuntimeDir "logs") -Force |
  Out-Null

if (-not $NoStopInstalled) {
  Step "Stopping installed OpenGameInstaller processes"
  Get-Process -Name OpenGameInstaller -ErrorAction SilentlyContinue |
    Stop-Process -Force
}

if (-not $SkipPackageBuild) {
  Step "Building workspace packages"
  Push-Location $repoRoot
  try {
    Run-Native "bun" @("run", "--filter", "./packages/*", "build")
  } finally {
    Pop-Location
  }
}

Step "Resolving Electron"
Push-Location $appDir
try {
  $electronPath = (& bun -e "console.log(require('electron'))").Trim()
  if ($LASTEXITCODE -ne 0 -or -not $electronPath) {
    throw "Failed to resolve Electron executable"
  }

  $env:OGI_DIRECTORY = $RuntimeDir
  $env:ELECTRON_EXEC_PATH = $electronPath

  Write-Host "Runtime data: $RuntimeDir"
  Write-Host "Electron:     $electronPath"

  Step "Starting OpenGameInstaller from source"
  Run-Native "bunx" @("electron-vite", "dev")
} finally {
  Pop-Location
}
