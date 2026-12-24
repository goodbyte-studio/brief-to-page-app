@echo off
setlocal DisableDelayedExpansion
title Brief to Page - First-time setup
pushd "%~dp0" || goto :failed
if not exist "logs" mkdir "logs" >nul 2>&1
>>"logs\setup.log" echo [%DATE% %TIME%] Setup launcher started
echo =========================================================
echo   Brief to Page - one-click local setup
echo =========================================================
call :find_node
if not errorlevel 1 goto :verify
echo Node.js is required. The official Node.js LTS installer can be opened through WinGet.
echo No installation happens unless you choose Yes. Windows may ask for admin approval.
where winget >nul 2>&1
if errorlevel 1 goto :manual
choice /C YN /N /M "Install Node.js LTS using WinGet now? [Y/N] "
if errorlevel 2 goto :manual
>>"logs\setup.log" echo [%DATE% %TIME%] User accepted official Node LTS install
winget install --id OpenJS.NodeJS.LTS --exact --source winget --interactive
if errorlevel 1 goto :manual
>>"logs\setup.log" echo [%DATE% %TIME%] Winget completed; verifying Node
call :find_node
if errorlevel 1 (
 echo Node.js is not visible to this window yet. Close this window, then run setup.bat again.
 goto :failed
)
:verify
node -e "const v=process.versions.node.split('.').map(Number); process.exit((v[0]===22&&v[1]>=13)||v[0]===24||v[0]===26?0:1)"
if errorlevel 1 (
 echo This Node.js version is not supported. Install a current Node 22.13+, 24 or 26 LTS release manually.
 >>"logs\setup.log" echo [%DATE% %TIME%] Unsupported Node version
 goto :manual
)
node "%~dp0scripts\launch-local.mjs" --setup
if errorlevel 1 goto :failed
goto :done
:find_node
where node >nul 2>&1
if not errorlevel 1 exit /b 0
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>&1
exit /b %ERRORLEVEL%
:manual
echo Install Node.js LTS from https://nodejs.org/en/download and then double-click setup.bat.
>>"logs\setup.log" echo [%DATE% %TIME%] Node prerequisite unavailable or install declined
:failed
echo Setup did not finish. See logs\setup.log for shareable setup diagnostics.
pause
popd >nul 2>&1
exit /b 1
:done
popd >nul 2>&1
endlocal
exit /b 0
