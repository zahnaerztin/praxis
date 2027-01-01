@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 wird benoetigt.
  pause
  exit /b 1
)
set "PRAXIS_DEMO=1"
set "PRAXIS_PORT=3080"
set "PRAXIS_ORIGIN=http://localhost:3080"
set "PRAXIS_HOST=127.0.0.1"
set "PRAXIS_DB=%~dp0data\demo.sqlite"
echo Praxiszimmer oeffnen: http://localhost:3080
node server.mjs
pause
