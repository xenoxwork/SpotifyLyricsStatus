#Requires -Version 5.1
<#
.SYNOPSIS
    SpotifyLyricsStatus — GitHub'a yayinlama yardimcisi.

.DESCRIPTION
    Degisiklikleri commit'ler ve https://github.com/xenoxwork/SpotifyLyricsStatus deposuna push eder.
    Push icin bu bilgisayarda GitHub girisinin olmasi gerekir (gh auth login, GitHub Desktop veya PAT).
    Depo henuz yoksa: https://github.com/new -> ad: SpotifyLyricsStatus -> Public -> Create repository.
#>
$ErrorActionPreference = "Continue"

$dir = Split-Path -Parent $PSScriptRoot
Set-Location $dir

$repo = "xenoxwork/SpotifyLyricsStatus"
$url  = "https://github.com/$repo.git"

$remotes = @(git remote)
if ($remotes -notcontains "origin") {
    git remote add origin $url
    Write-Host "origin eklendi: $url"
}

git add -A
$status = git status --porcelain
if ($status) {
    git commit -m "SpotifyLyricsStatus update"
    if ($LASTEXITCODE -ne 0) { Write-Host "Commit basarisiz." -ForegroundColor Red; exit 1 }
} else {
    Write-Host "Commit edilecek degisiklik yok."
}

Write-Host "Push ediliyor: origin main"
git push -u origin main
if ($LASTEXITCODE -eq 0) {
    Write-Host "Tamam: https://github.com/$repo" -ForegroundColor Green
    Write-Host "GitHub Release olusturuluyor (v*):"
    node tools\make-release.mjs
    exit 0
}

Write-Host ""
Write-Host "Push basarisiz — GitHub girisi gerekiyor:" -ForegroundColor Yellow
Write-Host "  1) Depo yoksa olustur: https://github.com/new  (ad: SpotifyLyricsStatus, Public)"
Write-Host "  2) Giris yap: GitHub Desktop uygulamasini kullan veya 'gh auth login' (GitHub CLI) calistir"
Write-Host "  3) Bu scripti tekrar calistir: powershell -ExecutionPolicy Bypass -File tools\publish.ps1"
exit 1
