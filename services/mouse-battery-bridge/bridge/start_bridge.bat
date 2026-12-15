@echo off
rem Start the mouse battery bridge in background.
rem ASCII-only on purpose: cmd.exe reads .bat as GBK here, so UTF-8 Chinese
rem text corrupts the following lines.
rem
rem The bridge calls FreeConsole() on startup, so it is NOT attached to this
rem window: closing the window will not kill it.
setlocal enabledelayedexpansion
cd /d "%~dp0"

rem Pick the first interpreter that can actually import hidapi.
set PY=
for %%P in (pythonw python) do (
  if not defined PY (
    %%P -c "import hid" >nul 2>nul
    if !errorlevel!==0 set PY=%%P
  )
)
if not defined PY (
  echo [FAIL] No Python with hidapi found.
  echo        Run:  python -m pip install hidapi
  pause
  exit /b 1
)

start "" !PY! "%~dp0acer_mc329_bridge.py"

rem Wait, then check twice before giving up.
ping -n 5 127.0.0.1 >nul
curl -s -m 3 http://127.0.0.1:17359/status >nul
if not errorlevel 1 goto ok
ping -n 4 127.0.0.1 >nul
curl -s -m 3 http://127.0.0.1:17359/status >nul
if not errorlevel 1 goto ok

echo [FAIL] Bridge did not start. Log: %~dp0bridge.log
pause
exit /b 1

:ok
echo [OK] Bridge is serving http://127.0.0.1:17359/status
echo      This window can be closed safely.
ping -n 3 127.0.0.1 >nul
