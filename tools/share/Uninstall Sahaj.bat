@echo off
rem Removes Sahaj from After Effects (for this Windows user). Your settings and presets are kept.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Uninstall
pause
