# setup-toolchain.ps1
# Menyiapkan lingkungan build MyDevice Sandiman (Rust + MSVC Build Tools + verifikasi Node).
# Jalankan sebagai Administrator:
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-toolchain.ps1
# Opsi:
#   -SkipBuildTools : hanya install/cek Rust
#   -VerifyOnly     : tidak install apa pun, hanya cek status
# Idempoten: komponen yang sudah terpasang akan dilewati.

[CmdletBinding()]
param(
    [switch]$SkipBuildTools,
    [switch]$VerifyOnly
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "    [OK] $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "    [WARN] $Message" -ForegroundColor Yellow
}

function Test-IsAdmin {
    return ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
        [Security.Principal.WindowsBuiltInRole]::Administrator
    )
}

function Refresh-Path {
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $user    = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machine;$user"
}

function Get-CargoBin {
    if ($env:CARGO_HOME) { return (Join-Path $env:CARGO_HOME 'bin') }
    return (Join-Path $env:USERPROFILE '.cargo\bin')
}

function Find-Exe([string]$Name, [string[]]$ExtraDirs) {
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($dir in $ExtraDirs) {
        $candidate = Join-Path $dir ($Name + '.exe')
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

function Invoke-Winget([string[]]$WingetArgs) {
    $winget = Find-Exe 'winget' @()
    if (-not $winget) { throw "winget tidak ditemukan. Install 'App Installer' dari Microsoft Store atau gunakan instalasi manual di docs/fork/06-lingkungan-build.md." }
    Write-Host "    > winget $($WingetArgs -join ' ')" -ForegroundColor DarkGray
    & $winget @WingetArgs
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "winget keluar dengan kode $LASTEXITCODE (mungkin sudah terpasang / perlu restart). Lanjut cek komponen."
    }
}

Write-Step "Cek hak akses & lingkungan awal"

$isAdmin = Test-IsAdmin
$cargoBin = Get-CargoBin
Refresh-Path
$env:Path = "$env:Path;$cargoBin"

Write-Host "    Admin   : $isAdmin"
Write-Host "    User    : $env:USERNAME"
Write-Host "    Workdir : $(Get-Location)"
Write-Host "    CargoBin: $cargoBin"

if (-not $isAdmin) {
    Write-Warn "Script ini sebaiknya dijalankan sebagai Administrator (VS Build Tools membutuhkan elevasi)."
}

$hasRust = $null -ne (Find-Exe 'rustc' @($cargoBin))
$hasCargo = $null -ne (Find-Exe 'cargo' @($cargoBin))
$hasRustup = $null -ne (Find-Exe 'rustup' @($cargoBin))
$hasNode = $null -ne (Find-Exe 'node' @())
$hasNpm = $null -ne (Find-Exe 'npm' @())

Write-Step "Status komponen terpasang"
Write-Ok "rustc : $((Find-Exe 'rustc' @($cargoBin)))" ; if (-not $hasRust)  { Write-Warn "rustc belum ada" }
if ($hasCargo)  { Write-Ok "cargo : $((Find-Exe 'cargo' @($cargoBin)))" } else { Write-Warn "cargo belum ada" }
if ($hasRustup) { Write-Ok "rustup: $((Find-Exe 'rustup' @($cargoBin)))" } else { Write-Warn "rustup belum ada" }
if ($hasNode)   { Write-Ok "node  : $((& node --version))" } else { Write-Warn "node belum ada" }
if ($hasNpm)    { Write-Ok "npm   : $((& npm --version))" } else { Write-Warn "npm belum ada" }

$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$hasVs = $false
if (Test-Path $vswhere) {
    $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>$null
    if ($vsPath) { $hasVs = $true }
}
if ($hasVs) { Write-Ok "MSVC Build Tools (VCTools) terdeteksi" } else { Write-Warn "MSVC Build Tools (VCTools) belum terdeteksi" }

if ($VerifyOnly) {
    Write-Step "VerifyOnly selesai (tidak ada instalasi dijalankan)."
    exit 0
}

if (-not $hasRust) {
    Write-Step "Install Rust (rustup) via winget"
    Invoke-Winget @('install', '--id', 'Rustlang.Rustup', '-e', '--accept-package-agreements', '--accept-source-agreements', '--silent')
    Refresh-Path
    $env:Path = "$env:Path;$cargoBin"
} else {
    Write-Step "Rust sudah terpasang - lewati instalasi"
}

if (-not $SkipBuildTools -and -not $hasVs) {
    Write-Step "Install Visual Studio 2022 Build Tools (workload VCTools) via winget"
    Write-Host "    Ini mengunduh beberapa GB dan bisa memakan waktu 5-20 menit..." -ForegroundColor DarkGray
    Invoke-Winget @(
        'install', '--id', 'Microsoft.VisualStudio.2022.BuildTools', '-e',
        '--accept-package-agreements', '--accept-source-agreements',
        '--override', '--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --norestart'
    )
} elseif ($hasVs) {
    Write-Step "MSVC Build Tools sudah terpasang - lewati instalasi"
} else {
    Write-Step "SkipBuildTools aktif - lewati VS Build Tools"
}

Write-Step "Set toolchain Rust default (stable-msvc) & komponen"
Refresh-Path
$env:Path = "$env:Path;$cargoBin"
$rustup = Find-Exe 'rustup' @($cargoBin)
if ($rustup) {
    & $rustup default stable-msvc
    & $rustup component add rustfmt clippy
} else {
    Write-Warn "rustup tidak ditemukan di PATH. Buka terminal baru lalu jalankan: rustup default stable-msvc; rustup component add rustfmt clippy"
}

Write-Step "Verifikasi akhir"
Refresh-Path
$env:Path = "$env:Path;$cargoBin"
$rustc = Find-Exe 'rustc' @($cargoBin)
$cargo = Find-Exe 'cargo' @($cargoBin)
if ($rustc) { Write-Ok "rustc: $(& $rustc --version)" } else { Write-Warn "rustc masih belum ditemukan (coba buka terminal baru)" }
if ($cargo) { Write-Ok "cargo: $(& $cargo --version)" } else { Write-Warn "cargo masih belum ditemukan (coba buka terminal baru)" }
if (Find-Exe 'node' @()) { Write-Ok "node : $(& node --version)" }
if (Find-Exe 'npm' @())  { Write-Ok "npm  : $(& npm --version)" }

Write-Host ""
Write-Host "Selesai. Jika linker MSVC belum terdeteksi saat cargo build, buka terminal baru (atau restart) lalu jalankan:" -ForegroundColor Cyan
Write-Host "  cd C:\Users\Administrator\mydevice-sandiman"
Write-Host "  npm install"
Write-Host "  npm run build"
Write-Host "  cd src-tauri; cargo check --all-targets; cargo test --lib"
