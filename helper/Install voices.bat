@echo off
rem One-time setup for natural character voices (Kokoro). About 420 MB in total.
rem Put this file next to iq-helper.py (or iq-forge-bridge.py) and double-click it.
rem It installs into a "voice" folder beside it and never touches Forge's own files.
title Installing Outer Realm voices
set "HERE=%~dp0"
set "HELPER=%HERE%iq-helper.py"
if not exist "%HELPER%" set "HELPER=%HERE%iq-forge-bridge.py"
if not exist "%HELPER%" (
  echo iq-helper.py was not found next to this file.
  echo Put this file in the same folder as the helper, then run it again.
  pause
  exit /b 1
)
rem Forge's python: the helper can sit beside the webui folder (E:\Forge) or inside it (webui\)
set "PY="
if exist "%HERE%..\system\python\python.exe" set "PY=%HERE%..\system\python\python.exe"
if not defined PY if exist "%HERE%system\python\python.exe" set "PY=%HERE%system\python\python.exe"
if not defined PY if exist "%HERE%webui_forge_cu121_torch231\system\python\python.exe" set "PY=%HERE%webui_forge_cu121_torch231\system\python\python.exe"
if not defined PY if exist "%HERE%..\..\system\python\python.exe" set "PY=%HERE%..\..\system\python\python.exe"
if not defined PY set "PY=python"
echo Using %PY%
"%PY%" "%HELPER%" --install-voices
echo.
echo When it says "Voices are ready", close the picture helper window and start it again.
pause
