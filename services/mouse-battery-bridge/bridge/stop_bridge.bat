@echo off
rem Stop the mouse battery bridge.
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*acer_mc329_bridge*' } | ForEach-Object { Write-Host ('stopping PID ' + $_.ProcessId); Stop-Process -Id $_.ProcessId -Force }"
ping -n 2 127.0.0.1 >nul
echo Stopped.
ping -n 3 127.0.0.1 >nul
