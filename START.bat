@echo off
title FH6 Telemetry - Serveur
cd /d "%~dp0"

:: Utiliser le Python du venv si disponible, sinon Python systeme
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe launch_server.py
) else (
    echo.
    echo  [AVERTISSEMENT] Environnement virtuel non trouve.
    echo  Lancez d'abord INSTALL.bat pour installer les dependances.
    echo.
    echo  Tentative avec Python systeme...
    echo.
    python launch_server.py
)
pause
