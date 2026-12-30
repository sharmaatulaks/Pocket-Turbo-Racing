@echo off
title Pocket Turbo Racing — Mini NFS Arcade
cd /d "%~dp0"

echo =================================================================
echo   Pocket Turbo Racing (5 Cars * 4 Upgrades * 3 Circuits * Cheats)
echo   http://127.0.0.1:8101
echo =================================================================
echo.

where python >nul 2>nul
if %errorlevel% equ 0 (
    start "" "http://127.0.0.1:8101/?v=7"
    python server.py
    goto :eof
)

where py >nul 2>nul
if %errorlevel% equ 0 (
    start "" "http://127.0.0.1:8101/?v=7"
    py server.py
    goto :eof
)

echo Opening index.html directly in your browser...
start "" "%~dp0index.html"
pause
