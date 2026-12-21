#Requires -Version 5.1
<#
.SYNOPSIS
    SpotifyLyricsStatus (Vencord userplugin) - one-command installer for Windows.

.DESCRIPTION
    Builds Vencord from source with the SpotifyLyricsStatus userplugin and installs it into the
    Vencord that Discord already loads (%APPDATA%\Vencord\dist).

    Prerequisite: Vencord must already be installed with the official installer (https://vencord.dev).

    Steps:
      1. Checks Node.js >= 22, pnpm, git and an existing Vencord installation.
      2. Clones Vencord (shallow) into .\vencord if it is missing (falls back to the source zip).
      3. Copies .\plugin\* into .\vencord\src\userplugins\spotifyLyricsStatus.desktop.
      4. pnpm install (first run), pnpm test:ts, pnpm buildStandalone.
      5. Verifies the build really contains the plugin.
      6. Closes Discord, backs up %APPDATA%\Vencord\dist to dist-backup-<timestamp> and copies the new build in.
      7. Disables Vencord auto-update so the official updater cannot wipe the custom build.
      8. Starts Discord again.

    Double-click KURULUM.cmd to run it without typing anything. The window stays open at the end
    (and on errors) so the message can be read.

.PARAMETER SkipBuild
    Only re-copy the existing .\vencord\dist build into the installed Vencord.

.PARAMETER UpdateVencord
    Run "git pull --ff-only" in .\vencord before building (use after a Discord update).

.PARAMETER KeepAutoUpdate
    Leave Vencord's auto-update setting alone (it will remove the plugin on the next Vencord release).

.PARAMETER RestartDiscord
    Close and relaunch Discord after installing (it is also relaunched if it was open when installing).

.PARAMETER NoPause
    Do not wait for Enter at the end (used by KURULUM.cmd, which pauses itself).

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
    [switch]$RestartDiscord,
    [switch]$NoPause
)

$ErrorActionPreference = "Stop"
# PowerShell 7.4+: a native command writing to stderr must not abort the script (pnpm does that on purpose).
if (Test-Path variable:PSNativeCommandUseErrorActionPreference) { $PSNativeCommandUseErrorActionPreference = $false }
try { $OutputEncoding = [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

function Write-Step([string]$Message) { Write-Host ""; Write-Host "==> $Message" -ForegroundColor Cyan }

function Wait-Exit {
    if ($NoPause) { return }
    try {
        if ($Host.Name -eq "ConsoleHost" -and -not [Console]::IsInputRedirected) {
            Write-Host ""
            Read-Host "Kapatmak icin Enter'a bas" | Out-Null
        }
    } catch { /* no console to wait on */ }
}

function Fail([string]$Message) {
    Write-Host ""
    Write-Host "HATA: $Message" -ForegroundColor Red
    Wait-Exit
    exit 1
}

function Start-Discord {
    $updateExe = Join-Path $env:LOCALAPPDATA "Discord\Update.exe"
    if (Test-Path $updateExe) {
        Start-Process -FilePath $updateExe -ArgumentList "--processStart", "Discord.exe"
        return $true
    }
    $discordExe = Get-ChildItem (Join-Path $env:LOCALAPPDATA "Discord") -Filter "Discord.exe" -Recurse -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($discordExe) {
        Start-Process -FilePath $discordExe.FullName
        return $true
    }
    return $false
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

try {
    # ---------------------------------------------------------------- 1. prerequisites
    Write-Step "On kontroller"
    Write-Host "    Proje: $ProjectDir"

    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Fail ("Node.js bulunamadi (22 veya uzeri gerekli).`n" +
              "        Indir: https://nodejs.org  (LTS) - kurduktan sonra bu pencereyi kapatip KURULUM.cmd'yi tekrar ac.")
    }
    $nodeVersion = (& node --version).Trim()
    $nodeMajor = [int]($nodeVersion.TrimStart("v").Split(".")[0])
    Write-Host "    Node.js: $nodeVersion"
    if ($nodeMajor -lt 22) {
        Fail ("Node.js 22+ gerekli, mevcut: $nodeVersion`n" +
              "        https://nodejs.org adresinden guncelle, sonra KURULUM.cmd'yi tekrar ac.")
    }

    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        Write-Host "    pnpm bulunamadi, npm ile kuruluyor (npm install -g pnpm)..." -ForegroundColor Yellow
        & npm install -g pnpm 2>&1 | ForEach-Object { "    $_" }
        $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
        if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
            Fail "pnpm kurulamadi. Elle kur: npm i -g pnpm  (sonra KURULUM.cmd'yi tekrar ac)."
        }
    }
    Write-Host "    pnpm: $((& pnpm --version) 2>$null)"

    if (-not (Test-Path $InstalledDist)) {
        Fail ("Vencord kurulu degil: $InstalledDist yok.`n" +
              "        Once resmi Vencord kurulumunu yap: https://vencord.dev  (Install -> Windows)`n" +
              "        Discord'u bir kez acip Ayarlar -> Vencord gorundugunu dogrula, sonra KURULUM.cmd'yi tekrar ac.")
    }
    if (-not (Test-Path $PluginSrcDir)) { Fail "Plugin kaynagi yok: $PluginSrcDir  (zip'i eksik cikarmis olabilirsin)." }

    # ---------------------------------------------------------------- 2. Vencord source tree
    if (-not (Test-Path (Join-Path $VencordDir "package.json"))) {
        $cloned = $false
        if (Get-Command git -ErrorAction SilentlyContinue) {
            Write-Step "Vencord kaynak kodu indiriliyor (git clone)"
            & git clone --depth 1 https://github.com/Vendicated/Vencord.git $VencordDir
            if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $VencordDir "package.json"))) {
                $cloned = $true
            } else {
                Write-Host "    git clone basarisiz; kaynak zip olarak indirilecek." -ForegroundColor Yellow
                if (Test-Path $VencordDir) { Remove-Item -Path $VencordDir -Recurse -Force -ErrorAction SilentlyContinue }
            }
        }
        if (-not $cloned) {
            Write-Step "Vencord kaynak kodu indiriliyor (zip)"
            $zip = Join-Path $env:TEMP "vencord-source.zip"
            $tmp = Join-Path $env:TEMP "vencord-source"
            try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
            if (Test-Path $tmp) { Remove-Item -Path $tmp -Recurse -Force }
            Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/Vendicated/Vencord/archive/refs/heads/main.zip" -OutFile $zip
            Expand-Archive -Path $zip -DestinationPath $tmp -Force
            $inner = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
            if (-not $inner) { Fail "Vencord zip'i acilamadi." }
            if (Test-Path $VencordDir) { Remove-Item -Path $VencordDir -Recurse -Force }
            Move-Item -Path $inner.FullName -Destination $VencordDir
            Remove-Item -Path $zip -Force -ErrorAction SilentlyContinue
            if (-not (Test-Path (Join-Path $VencordDir "package.json"))) { Fail "Vencord kaynagi indirilemedi." }
        }
    } else {
        Write-Host "    Vencord kaynagi mevcut: $VencordDir"
        if ($UpdateVencord -and (Test-Path (Join-Path $VencordDir ".git"))) {
            Write-Step "Vencord kaynagi guncelleniyor: git pull --ff-only"
            Push-Location $VencordDir
            try {
                & git pull --ff-only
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
                & pnpm install --frozen-lockfile
                if ($LASTEXITCODE -ne 0) { Fail "pnpm install basarisiz. Internet baglantini kontrol edip tekrar dene." }
            }

            Write-Step "Tip kontrolu: pnpm test:ts"
            & pnpm test:ts
            if ($LASTEXITCODE -ne 0) { Fail "TypeScript tip kontrolu basarisiz (Vencord surumu degismis olabilir: -UpdateVencord ile dene)." }

            Write-Step "Build: pnpm buildStandalone"
            & pnpm buildStandalone
            if ($LASTEXITCODE -ne 0) { Fail "Vencord build basarisiz." }
        } finally {
            Pop-Location
        }
    }

    # ---------------------------------------------------------------- 5. verify the build
    Write-Step "Build dogrulaniyor"
    $builtRenderer = Join-Path $BuiltDistDir "renderer.js"
    $builtPatcher  = Join-Path $BuiltDistDir "patcher.js"
    if (-not (Test-Path $builtRenderer)) { Fail "Build cikti yok: $builtRenderer  (once -SkipBuild olmadan calistir)." }
    if (-not (Select-String -Path $builtRenderer -Pattern $PluginName -Quiet)) {
        Fail "renderer.js icinde $PluginName bulunamadi (plugin derlenmemis)."
    }
    if (-not (Select-String -Path $builtPatcher -Pattern $PluginName -Quiet)) {
        Fail "patcher.js icinde $PluginName bulunamadi (native.ts derlenmemis)."
    }
    Write-Host "    renderer.js + patcher.js icinde $PluginName dogrulandi"

    # ---------------------------------------------------------------- 6. stop Discord, backup + install
    $discordWasRunning = $false
    $discordProcs = @(Get-Process -Name Discord -ErrorAction SilentlyContinue)
    if ($discordProcs.Count -gt 0) {
        $discordWasRunning = $true
        Write-Step "Discord kapatiliyor (dist dosyalari kilitli olmasin diye)"
        $discordProcs | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
    }

    $backupDir = Join-Path $VencordDataDir ("dist-backup-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
    Write-Step "Mevcut Vencord dist yedekleniyor -> $backupDir"
    Copy-Item -Path $InstalledDist -Destination $backupDir -Recurse

    Write-Step "Yeni build kopyalaniyor -> $InstalledDist"
    foreach ($file in $DistFiles) {
        $source = Join-Path $BuiltDistDir $file
        if (Test-Path $source) {
            $target = Join-Path $InstalledDist $file
            $copied = $false
            for ($attempt = 1; $attempt -le 5 -and -not $copied; $attempt++) {
                try {
                    Copy-Item -Path $source -Destination $target -Force
                    $copied = $true
                } catch {
                    if ($attempt -eq 5) {
                        Fail ("$file kopyalanamadi: $($_.Exception.Message)`n" +
                              "        Discord'u tamamen kapat (tepsi simgesi -> Quit) ve KURULUM.cmd'yi tekrar ac.")
                    }
                    Start-Sleep -Milliseconds 700
                }
            }
        }
    }

    if (-not (Select-String -Path (Join-Path $InstalledDist "renderer.js") -Pattern $PluginName -Quiet)) {
        Fail "Kopyalama sonrasi $InstalledDist\renderer.js icinde $PluginName yok."
    }
    Write-Host "    Kurulu Vencord dist guncellendi ve dogrulandi"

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
            & node $disableScript
        } else {
            Write-Host "    tools\disable-autoupdate.mjs yok, atlandi" -ForegroundColor Yellow
        }
    }

    # ---------------------------------------------------------------- 8. restart Discord
    if ($RestartDiscord -or $discordWasRunning) {
        Write-Step "Discord yeniden baslatiliyor"
        Start-Sleep -Seconds 1
        if (-not (Start-Discord)) {
            Write-Host "    Discord.exe bulunamadi; Discord'u elle ac." -ForegroundColor Yellow
        }
    } else {
        Write-Host ""
        Write-Host "Discord'u ac (kapaliysa) veya tamamen kapatip yeniden ac (tepsi simgesine sag tik > Quit dahil)." -ForegroundColor Yellow
    }

    Write-Host ""
    Write-Host "Kurulum tamam." -ForegroundColor Green
    Write-Host "Discord > Ayarlar > Vencord > Plugins > $PluginName acik mi kontrol et."
    Write-Host "Spotify bagli ve 'Spotify olarak durumumu goster' acik olmali."
    Wait-Exit
    exit 0
} catch {
    Write-Host ""
    Write-Host "BEKLENMEYEN HATA: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
    Wait-Exit
    exit 1
}
