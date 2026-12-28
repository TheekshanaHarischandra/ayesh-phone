@echo off
title Ayesh Phones POS - Launcher
echo ========================================
echo   Ayesh Phones - POS & Repair System
echo ========================================
echo.

REM Make sure we're in the right directory
cd /d "%~dp0"

REM Check if node_modules exists
if not exist "node_modules\electron\dist\electron.exe" (
    echo [ERROR] Electron not found. Please run: npm install
    echo.
    pause
    exit /b 1
)

REM Check if the app is built
if not exist "dist\index.html" (
    echo [INFO] App not built yet. Building now - please wait...
    echo.
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed. Check error above.
        pause
        exit /b 1
    )
)

echo Starting Ayesh Phones POS...
echo.

REM Clear the ELECTRON_RUN_AS_NODE variable and launch
set ELECTRON_RUN_AS_NODE=
start "" "node_modules\electron\dist\electron.exe" "."

