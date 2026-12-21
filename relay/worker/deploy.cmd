@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo LCARS - G7 private camera / Cloudflare Workers
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org/ then reopen this file.
  goto failure
)
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto failure
call npm.cmd test
if errorlevel 1 goto failure
call npm.cmd run check
if errorlevel 1 goto failure
call npm.cmd run deploy
if errorlevel 1 goto failure
echo Ready. See the two file paths above.
pause
exit /b 0
:failure
echo Setup did not complete. Check the message above.
pause
exit /b 1
