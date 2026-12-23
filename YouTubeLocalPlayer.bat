@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Dang cai dat thu vien...
  call npm install
)
start "" "http://127.0.0.1:3210"
node server.js
