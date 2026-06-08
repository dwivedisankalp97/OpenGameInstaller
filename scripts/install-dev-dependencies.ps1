param(
  [switch]$Clean
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Initialize-NvmForCurrentProcess {
  $nvmHome = $env:NVM_HOME
  if (-not $nvmHome) {
    $nvmHome = [Environment]::GetEnvironmentVariable("NVM_HOME", "User")
  }
  if (-not $nvmHome) {
    $nvmHome = [Environment]::GetEnvironmentVariable("NVM_HOME", "Machine")
  }

  $nvmSymlink = $env:NVM_SYMLINK
  if (-not $nvmSymlink) {
    $nvmSymlink = [Environment]::GetEnvironmentVariable("NVM_SYMLINK", "User")
  }
  if (-not $nvmSymlink) {
    $nvmSymlink = [Environment]::GetEnvironmentVariable("NVM_SYMLINK", "Machine")
  }

  if ($nvmHome) {
    $env:NVM_HOME = $nvmHome
  }
  if ($nvmSymlink) {
    $env:NVM_SYMLINK = $nvmSymlink
    $nodeFromNvm = Join-Path $nvmSymlink "node.exe"
    if (Test-Path -LiteralPath $nodeFromNvm) {
      $pathEntries = @($env:PATH -split ';' | Where-Object { $_ })
      if ($pathEntries -notcontains $nvmSymlink) {
        $env:PATH = @($nvmSymlink) + $pathEntries -join ';'
      }
    }
  }
}

function Run-Native([string]$File, [string[]]$Arguments) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
  }
}

function Grant-CurrentUserFullControl([string]$Path, [switch]$Recursive) {
  $identity = "$env:USERDOMAIN\$env:USERNAME"
  $arguments = @(
    $Path,
    "/grant",
    "${identity}:(OI)(CI)F",
    "/Q"
  )
  if ($Recursive) {
    $arguments += @("/T", "/C")
  }

  Run-Native "icacls" $arguments
}

function Remove-WorkspaceDirectory([string]$Path, [string]$RepoRoot) {
  if (-not (Test-Path -LiteralPath $Path)) {
    return
  }

  $resolvedRepo = [System.IO.Path]::GetFullPath($RepoRoot).TrimEnd('\', '/')
  $resolvedTarget = [System.IO.Path]::GetFullPath((Resolve-Path -LiteralPath $Path).Path).TrimEnd('\', '/')

  if (-not $resolvedTarget.StartsWith(
      $resolvedRepo + [System.IO.Path]::DirectorySeparatorChar,
      [System.StringComparison]::OrdinalIgnoreCase
    )) {
    throw "Refusing to remove dependency directory outside the repository: $resolvedTarget"
  }

  try {
    Remove-Item -LiteralPath $resolvedTarget -Recurse -Force
  } catch {
    Write-Warning "Unable to remove $resolvedTarget. Repairing permissions and retrying."
    Grant-CurrentUserFullControl $resolvedTarget -Recursive
    try {
      Remove-Item -LiteralPath $resolvedTarget -Recurse -Force
    } catch {
      $remainingEntry = Get-ChildItem -LiteralPath $resolvedTarget -Force -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($null -eq $remainingEntry) {
        Write-Warning "Leaving empty dependency directory in place because Windows denied deleting the directory itself."
        return
      }

      throw
    }
  }
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir

Initialize-NvmForCurrentProcess

Step "Checking development environment"
Run-Native "powershell" @(
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  (Join-Path $scriptDir "check-dev-environment.ps1"),
  "-SkipDependencyTreeCheck"
)

if (-not $Clean) {
  Step "Checking existing dependency tree"
  & powershell -ExecutionPolicy Bypass -File (Join-Path $scriptDir "check-dev-environment.ps1")
  if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "Dependencies are already installed and healthy. Use -Clean to force a reinstall." -ForegroundColor Green
    exit 0
  }

  Write-Warning "Existing dependencies need repair. Continuing with install. If Bun reports EEXIST for workspace links, rerun with -Clean."
}

if ($Clean) {
  Step "Removing existing dependency directories"
  Remove-WorkspaceDirectory (Join-Path $repoRoot "node_modules") $repoRoot
  Remove-WorkspaceDirectory (Join-Path $repoRoot "application\node_modules") $repoRoot
  Remove-WorkspaceDirectory (Join-Path $repoRoot "updater\node_modules") $repoRoot
}

Step "Installing workspace dependencies"
$installArgs = @(
  "install",
  "--frozen-lockfile",
  "--linker=hoisted",
  "--ignore-scripts"
)
$isWindowsPlatform = [System.Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT
if ($isWindowsPlatform) {
  $installArgs += "--backend=copyfile"
}
Run-Native "bun" $installArgs

Step "Installing esbuild binaries"
$esbuildInstallers = @(
  "node_modules\esbuild\install.js",
  "node_modules\electron-vite\node_modules\esbuild\install.js",
  "node_modules\vite\node_modules\esbuild\install.js"
)
foreach ($installer in $esbuildInstallers) {
  $installerPath = Join-Path $repoRoot $installer
  if (Test-Path -LiteralPath $installerPath) {
    Run-Native "node" @($installer)
  }
}

Step "Installing node-datachannel prebuilt binary"
$nodeDatachannelDir = Join-Path $repoRoot "node_modules\node-datachannel"
$nodeDatachannelBinary = Join-Path $nodeDatachannelDir "build\Release\node_datachannel.node"
if (Test-Path -LiteralPath $nodeDatachannelDir) {
  if (-not (Test-Path -LiteralPath $nodeDatachannelBinary)) {
    $prebuildInstallBin = Join-Path $nodeDatachannelDir "node_modules\prebuild-install\bin.js"
    if (-not (Test-Path -LiteralPath $prebuildInstallBin)) {
      $prebuildInstallBin = Join-Path $repoRoot "node_modules\prebuild-install\bin.js"
    }
    if (-not (Test-Path -LiteralPath $prebuildInstallBin)) {
      throw "Unable to locate prebuild-install for node-datachannel"
    }

    Push-Location $nodeDatachannelDir
    try {
      Run-Native "node" @($prebuildInstallBin, "-r", "napi")
    } finally {
      Pop-Location
    }
  }
}

Step "Verifying Electron binary"
Push-Location $repoRoot
try {
  & node -e "try { console.log(require('electron')) } catch { process.exit(1) }" 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Electron did not resolve after install. Reinstalling Electron binary without cache."

    $electronDist = Join-Path $repoRoot "node_modules\electron\dist"
    $electronPathMarker = Join-Path $repoRoot "node_modules\electron\path.txt"
    Remove-WorkspaceDirectory $electronDist $repoRoot
    if (Test-Path -LiteralPath $electronPathMarker) {
      Remove-Item -LiteralPath $electronPathMarker -Force
    }

    $previousForceNoCache = $env:force_no_cache
    try {
      $env:force_no_cache = "true"
      Run-Native "node" @("node_modules\electron\install.js")
    } finally {
      $env:force_no_cache = $previousForceNoCache
    }

    Run-Native "node" @("-e", "console.log(require('electron'))")
  }
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Dependencies are installed and Electron resolves." -ForegroundColor Green
