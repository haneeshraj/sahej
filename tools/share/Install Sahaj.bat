@echo off
rem Installs Sahaj for After Effects (for this Windows user). Close After Effects first.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
pause
