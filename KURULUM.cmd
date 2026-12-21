@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title SpotifyLyricsStatus Kurulum
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -NoPause %*
echo.
echo Kapatmak icin bir tusa bas...
pause >nul
