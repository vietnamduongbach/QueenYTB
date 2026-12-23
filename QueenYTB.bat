@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Can cai Node.js 18 tro len: https://nodejs.org
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo Can cai FFmpeg de phat video.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Dang cai dat thu vien...
  call npm install
)
start "" "http://127.0.0.1:3210"
node server.js
