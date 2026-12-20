#Requires -Version 5.1
<#
.SYNOPSIS
    SpotifyLyricsStatus (Vencord userplugin) — one-command installer for Windows.

.DESCRIPTION
    Builds Vencord from source with the SpotifyLyricsStatus userplugin and installs it into the
    Vencord that Discord already loads (%APPDATA%\Vencord\dist).

    Prerequisite: Vencord must already be installed with the official installer (https://vencord.dev).

    Steps:
      1. Checks Node.js >= 22, pnpm, git and an existing Vencord installation.
      2. Clones Vencord (shallow) into .\vencord if it is missing.
      3. Copies .\plugin\* into .\vencord\src\userplugins\spotifyLyricsStatus.desktop.
      4. pnpm install (first run), pnpm test:ts, pnpm buildStandalone.
      5. Verifies the build really contains the plugin.
      6. Backs up %APPDATA%\Vencord\dist to dist-backup-<timestamp> and copies the new build in.
      7. Disables Vencord auto-update so the official updater cannot wipe the custom build.

.PARAMETER SkipBuild
    Only re-copy the existing .\vencord\dist build into the installed Vencord.

.PARAMETER UpdateVencord
    Run "git pull --ff-only" in .\vencord before building (use after a Discord update).

.PARAMETER KeepAutoUpdate
    Leave Vencord's auto-update setting alone (it will remove the plugin on the next Vencord release).

.PARAMETER RestartDiscord
    Close and relaunch Discord after installing.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\install.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\install.ps1 -RestartDiscord
#>
[CmdletBinding()]
param(
    [switch]$SkipBuild,
    [switch]$UpdateVencord,
    [switch]$KeepAutoUpdate,
    [switch]$RestartDiscord
)

$ErrorActionPreference = "Stop"

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }
function Fail([string]$Message) {
    Write-Host "HATA: $Message" -ForegroundColor Red
    exit 1
}

$ProjectDir      = $PSScriptRoot
$PluginSrcDir    = Join-Path $ProjectDir "plugin"
$VencordDir      = Join-Path $ProjectDir "vencord"
$PluginName      = "SpotifyLyricsStatus"
$PluginDirName   = "spotifyLyricsStatus.desktop"
$TargetPluginDir = Join-Path $VencordDir "src\userplugins\$PluginDirName"
$BuiltDistDir    = Join-Path $VencordDir "dist"
$VencordDataDir  = Join-Path $env:APPDATA "Vencord"
$InstalledDist   = Join-Path $VencordDataDir "dist"
$SettingsFile    = Join-Path $VencordDataDir "settings\settings.json"

$DistFiles = @(
    "patcher.js", "patcher.js.LEGAL.txt", "patcher.js.map",
    "preload.js", "preload.js.map",
    "renderer.js", "renderer.js.LEGAL.txt", "renderer.js.map",
    "renderer.css", "renderer.css.map"
)

# ---------------------------------------------------------------- 1. prerequisites
Write-Step "On kontroller"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail "Node.js bulunamadi (22 veya uzeri gerekli)." }
$nodeVersion = (node --version).Trim()
$nodeMajor = [int]($nodeVersion.TrimStart("v").Split(".")[0])
if ($nodeMajor -lt 22) { Fail "Node.js 22+ gerekli, mevcut: $nodeVersion" }
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { Fail "pnpm bulunamadi. Kurulum: npm i -g pnpm" }
if (-not (Test-Path $InstalledDist)) {
    Fail ("Vencord kurulu degil ($InstalledDist yok).`n" +
          "        Once resmi Vencord kurulumunu yap: https://vencord.dev (Install -> Windows)`n" +
          "        Discord'u bir kez acip Vencord'un calistigini dogrula, sonra bu scripti tekrar calistir.")
}
if (-not (Test-Path $PluginSrcDir)) { Fail "Plugin kaynagi yok: $PluginSrcDir" }

# ---------------------------------------------------------------- 2. Vencord source tree
if (-not (Test-Path (Join-Path $VencordDir "package.json"))) {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail "git bulunamadi." }
    Write-Step "Vencord kaynak kodu indiriliyor: $VencordDir"
    git clone --depth 1 https://github.com/Vendicated/Vencord.git $VencordDir
    if ($LASTEXITCODE -ne 0) { Fail "git clone basarisiz." }
} else {
    Write-Host "    Vencord kaynagi mevcut: $VencordDir"
    if ($UpdateVencord -and (Test-Path (Join-Path $VencordDir ".git"))) {
        Write-Step "Vencord kaynagi guncelleniyor: git pull --ff-only"
        Push-Location $VencordDir
        try {
            git pull --ff-only
            if ($LASTEXITCODE -ne 0) {
                Write-Host "    git pull basarisiz; mevcut kaynakla devam ediliyor." -ForegroundColor Yellow
            }
        } finally {
            Pop-Location
        }
    }
}

# ---------------------------------------------------------------- 3. sync the userplugin
Write-Step "Plugin kopyalaniyor -> $TargetPluginDir"
$LegacyPluginDir = Join-Path $VencordDir "src\userplugins\spotifyLyricsStatus"
if (Test-Path $LegacyPluginDir) {
    # Older local installs used a folder without the .desktop target suffix; two copies would
    # register the plugin twice, so drop the legacy folder.
    Remove-Item -Path $LegacyPluginDir -Recurse -Force
}
New-Item -ItemType Directory -Force $TargetPluginDir | Out-Null
# Remove stale sources from older versions (files that no longer exist in plugin\)
Get-ChildItem -Path $TargetPluginDir -File -Filter "*.ts*" | Where-Object {
    -not (Test-Path (Join-Path $PluginSrcDir $_.Name))
} | Remove-Item -Force
Copy-Item -Path (Join-Path $PluginSrcDir "*") -Destination $TargetPluginDir -Force

# ---------------------------------------------------------------- 4. build
if (-not $SkipBuild) {
    Push-Location $VencordDir
    try {
        if (-not (Test-Path (Join-Path $VencordDir "node_modules"))) {
            Write-Step "pnpm install (ilk kurulum, birkac dakika surebilir)"
            pnpm install --frozen-lockfile
            if ($LASTEXITCODE -ne 0) { Fail "pnpm install basarisiz." }
        }

        Write-Step "Tip kontrolu: pnpm test:ts"
        pnpm test:ts
        if ($LASTEXITCODE -ne 0) { Fail "TypeScript tip kontrolu basarisiz." }

        Write-Step "Build: pnpm buildStandalone"
        pnpm buildStandalone
        if ($LASTEXITCODE -ne 0) { Fail "Vencord build basarisiz." }
    } finally {
        Pop-Location
    }
}

# ---------------------------------------------------------------- 5. verify the build
Write-Step "Build dogrulaniyor"
$builtRenderer = Join-Path $BuiltDistDir "renderer.js"
$builtPatcher  = Join-Path $BuiltDistDir "patcher.js"
if (-not (Test-Path $builtRenderer)) { Fail "Build cikti yok: $builtRenderer" }
if (-not (Select-String -Path $builtRenderer -Pattern $PluginName -Quiet)) {
    Fail "renderer.js icinde $PluginName bulunamadi (plugin derlenmemis)."
}
if (-not (Select-String -Path $builtPatcher -Pattern $PluginName -Quiet)) {
    Fail "patcher.js icinde $PluginName bulunamadi (native.ts derlenmemis)."
}
Write-Host "    renderer.js + patcher.js icinde $PluginName dogrulandi"

# ---------------------------------------------------------------- 6. backup + install
$backupDir = Join-Path $VencordDataDir ("dist-backup-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
Write-Step "Mevcut Vencord dist yedekleniyor -> $backupDir"
Copy-Item -Path $InstalledDist -Destination $backupDir -Recurse

Write-Step "Yeni build kopyalaniyor -> $InstalledDist"
foreach ($file in $DistFiles) {
    $source = Join-Path $BuiltDistDir $file
    if (Test-Path $source) {
        Copy-Item -Path $source -Destination (Join-Path $InstalledDist $file) -Force
    }
}

# ---------------------------------------------------------------- 6b. remember paths for the in-app updater
$installInfoFile = Join-Path $VencordDataDir "spotifyLyricsStatus-install.json"
$installInfoJson = @{ vencordDir = $VencordDir; projectDir = $ProjectDir } | ConvertTo-Json
[System.IO.File]::WriteAllText($installInfoFile, $installInfoJson, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "    Kurulum bilgisi yazildi: $installInfoFile"

# ---------------------------------------------------------------- 7. keep the custom build safe
if (-not $KeepAutoUpdate) {
    Write-Step "Vencord otomatik guncellemesi kapatiliyor (custom build korunmasi icin)"
    $disableScript = Join-Path $ProjectDir "tools\disable-autoupdate.mjs"
    if (Test-Path $disableScript) {
        node $disableScript
    } else {
        Write-Host "    tools\disable-autoupdate.mjs yok, atlandi" -ForegroundColor Yellow
    }
}

# ---------------------------------------------------------------- 8. restart (optional)
if ($RestartDiscord) {
    Write-Step "Discord yeniden baslatiliyor"
    Get-Process Discord -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Seconds 2

    $updateExe = Join-Path $env:LOCALAPPDATA "Discord\Update.exe"
    if (Test-Path $updateExe) {
        Start-Process -FilePath $updateExe -ArgumentList "--processStart", "Discord.exe"
    } else {
        $discordExe = Get-ChildItem (Join-Path $env:LOCALAPPDATA "Discord") -Filter "Discord.exe" -Recurse -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -First 1
        if ($discordExe) { Start-Process -FilePath $discordExe.FullName }
    }
} else {
    Write-Host ""
    Write-Host "Discord'u tamamen kapatip yeniden ac (tepsi simgesine sag tik > Quit dahil)." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Kurulum tamam." -ForegroundColor Green
Write-Host "Discord > Ayarlar > Vencord > Plugins > $PluginName acik mi kontrol et."
Write-Host "Spotify bagli ve 'Spotify olarak durumumu goster' acik olmali."
