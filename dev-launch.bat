@echo off
title Ayesh Phones POS - Development Mode
echo ========================================
echo   Ayesh Phones POS - DEV MODE
echo   (Hot reload enabled)
echo ========================================
echo.

cd /d "%~dp0"

if not exist "node_modules" (
    echo [INFO] Installing dependencies...
    call npm install
)

set ELECTRON_RUN_AS_NODE=
call npm run dev

