@echo off
title FH6 Telemetry - Build .exe
cd /d "%~dp0"

if exist ".venv\Scripts\python.exe" (
    set PY=.venv\Scripts\python.exe
) else (
    echo.
    echo  [AVERTISSEMENT] Environnement virtuel non trouve.
    echo  Lancez d'abord INSTALL.bat pour installer les dependances.
    echo.
    set PY=python
)

%PY% -m pip show pyinstaller >nul 2>&1
if errorlevel 1 (
    echo Installation de PyInstaller...
    %PY% -m pip install pyinstaller
)

echo.
echo Construction de FH6Telemetry.exe...
%PY% -m PyInstaller fh6_telemetry.spec --noconfirm

echo.
echo Termine. L'executable se trouve dans dist\FH6Telemetry.exe
pause
