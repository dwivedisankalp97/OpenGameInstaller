param(
  [switch]$WarnOnly,
  [switch]$SkipDependencyTreeCheck
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$RequiredBunVersion = "1.3.14"
$RequiredNodeMajor = 22
$HadProblem = $false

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

function Report-Problem([string]$Message) {
  if ($WarnOnly) {
    Write-Warning $Message
    return
  }

  Write-Host "ERROR: $Message" -ForegroundColor Red
  $script:HadProblem = $true
}

function Get-CommandPath([string]$Name) {
  if ($Name -eq "node" -and $env:NVM_SYMLINK) {
    $nodeFromNvm = Join-Path $env:NVM_SYMLINK "node.exe"
    if (Test-Path -LiteralPath $nodeFromNvm) {
      return $nodeFromNvm
    }
  }

  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $command) {
    return $null
  }

  return $command.Source
}

function Test-IsUnderPath([string]$Path, [string]$Parent) {
  if (-not $Parent) {
    return $false
  }

  $fullPath = [System.IO.Path]::GetFullPath($Path).TrimEnd('\', '/')
  $fullParent = [System.IO.Path]::GetFullPath($Parent).TrimEnd('\', '/')

  return $fullPath.Equals($fullParent, [System.StringComparison]::OrdinalIgnoreCase) -or
    $fullPath.StartsWith(
      $fullParent + [System.IO.Path]::DirectorySeparatorChar,
      [System.StringComparison]::OrdinalIgnoreCase
    )
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$repoItem = Get-Item -LiteralPath $repoRoot -Force

Initialize-NvmForCurrentProcess

if (($repoItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
  Report-Problem "The repository root is a reparse point: $repoRoot. Clone OpenGameInstaller into a normal local folder, such as D:\opengameinstaller-src."
}

$oneDriveRoots = @(
  $env:OneDrive,
  $env:OneDriveConsumer,
  $env:OneDriveCommercial
) | Where-Object { $_ }

foreach ($oneDriveRoot in $oneDriveRoots) {
  if (Test-IsUnderPath $repoRoot $oneDriveRoot) {
    Report-Problem "The repository is inside OneDrive: $repoRoot. Bun/Electron/native addon installs can leave placeholder package folders there. Move the repo to a normal local folder, such as D:\opengameinstaller-src."
  }
}

$nodePath = Get-CommandPath "node"
if (-not $nodePath) {
  Report-Problem "Node.js was not found on PATH. Install/use Node $RequiredNodeMajor LTS before installing dependencies."
} else {
  $nodeVersion = (& $nodePath -p "process.versions.node").Trim()
  if ($LASTEXITCODE -ne 0 -or -not $nodeVersion) {
    Report-Problem "Unable to read Node.js version from '$nodePath'."
  }

  $nodeMajor = [int]($nodeVersion.Split('.')[0])
  if ($nodeMajor -ne $RequiredNodeMajor) {
    Report-Problem "Expected Node $RequiredNodeMajor.x for local app development, but found $nodeVersion at $nodePath. Node 24 is known to break this repo's native install path on Windows."
  }
}

$bunPath = Get-CommandPath "bun"
if (-not $bunPath) {
  Report-Problem "Bun was not found on PATH. Install Bun $RequiredBunVersion before installing dependencies."
} else {
  $bunVersion = (& bun --version).Trim()
  if ($LASTEXITCODE -ne 0 -or -not $bunVersion) {
    Report-Problem "Unable to read Bun version from '$bunPath'."
  }

  if ($bunVersion -ne $RequiredBunVersion) {
    Report-Problem "Expected Bun $RequiredBunVersion, but found $bunVersion at $bunPath."
  }
}

$electronPackageDir = Join-Path $repoRoot "node_modules\electron"
if (
  $nodePath -and
  (-not $SkipDependencyTreeCheck) -and
  (Test-Path -LiteralPath $electronPackageDir)
) {
  Push-Location $repoRoot
  try {
    $electronCheck = & $nodePath -e "try { console.log(require('electron')) } catch { process.exit(1) }" 2>&1
    if ($LASTEXITCODE -ne 0) {
      Report-Problem "Electron is present but not usable. Run 'bun run setup:install -- -Clean' after switching to the expected Node and Bun versions."
    }
  } finally {
    Pop-Location
  }
}

$nodeDatachannelPackageDir = Join-Path $repoRoot "node_modules\node-datachannel"
$nodeDatachannelBinary = Join-Path $nodeDatachannelPackageDir "build\Release\node_datachannel.node"
if (
  (-not $SkipDependencyTreeCheck) -and
  (Test-Path -LiteralPath $nodeDatachannelPackageDir) -and
  (-not (Test-Path -LiteralPath $nodeDatachannelBinary))
) {
  Report-Problem "node-datachannel is present but its native binary is missing. Run 'bun run setup:install -- -Clean' to install package files and fetch the prebuilt binary."
}

if ($HadProblem) {
  exit 1
}

Write-Host "Development environment check passed." -ForegroundColor Green
