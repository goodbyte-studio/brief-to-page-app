@echo off
setlocal DisableDelayedExpansion
title Brief to Page - Apply staged update
pushd "%~dp0" || exit /b 1
echo The original installation is kept intact.
echo Close the previous studio launcher before applying, so the same browser port can be reused.
choice /C YN /N /M "Start the verified staged version now? [Y/N] "
if errorlevel 2 goto :end
node "%~dp0scripts\activate-update.mjs"
if errorlevel 1 (
 echo Update could not be activated. The original folder is unchanged.
 pause
 popd
 exit /b 1
)
:end
popd
endlocal
