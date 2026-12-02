@echo off
rem Starts Scam Shield AI and opens it in its own window.
rem The desktop shortcut (made by "Create Desktop Shortcut.bat") runs this file.
title Scam Shield AI - keep this window open (close it to stop the app)
cd /d "%~dp0.."

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo First start: installing packages. This takes a few minutes...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

if not exist ".env" (
  echo No .env file found. Copy .env.example to .env and choose your database first.
  pause
  exit /b 1
)

call npm run app
if errorlevel 1 pause
