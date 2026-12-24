@echo off
setlocal DisableDelayedExpansion
title Brief to Page - Local Studio
pushd "%~dp0" || exit /b 1
echo Brief to Page - starting local studio
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js not found. Run setup.bat first.
 pause
 popd
 exit /b 1
)
node "%~dp0scripts\launch-local.mjs"
if errorlevel 1 (
 echo Startup failed. See logs\setup.log.
 pause
 popd
 exit /b 1
)
popd
endlocal
exit /b 0
