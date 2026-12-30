@echo off
title Card games server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed yet.
  echo Get the LTS version from https://nodejs.org, install it, then open this file again.
  pause
  exit /b
)
set OPEN_CONTROL=1
node server.js
echo.
echo The server has stopped.
pause
