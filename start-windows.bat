@echo off
rem Double-click to start RAFT on Windows. Needs Node.js 18+ (https://nodejs.org).
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS installer from https://nodejs.org and try again.
  pause
  exit /b 1
)
node "%~dp0server.js"
pause
