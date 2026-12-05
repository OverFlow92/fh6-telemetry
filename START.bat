@echo off
title FH6 Telemetry - Demarrage
cd /d "%~dp0"

:: 1. L'executable (aucun Python requis) : a cote de ce fichier, ou dans dist\
if exist "FH6Telemetry.exe" (
    start "" "FH6Telemetry.exe"
    exit /b 0
)
if exist "dist\FH6Telemetry.exe" (
    start "" "dist\FH6Telemetry.exe"
    exit /b 0
)

:: 2. Le Python du venv (installation des sources avec INSTALL.bat)
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe launch_server.py
    pause
    exit /b 0
)

:: 3. Le lanceur "py" (souvent present meme quand python n'est pas dans le PATH)
py -3 --version >nul 2>&1
if not errorlevel 1 (
    py -3 -c "import fastapi, uvicorn" >nul 2>&1
    if not errorlevel 1 (
        py -3 launch_server.py
        pause
        exit /b 0
    )
)

:: 4. Python systeme (si les dependances sont installees)
python --version >nul 2>&1
if not errorlevel 1 (
    python -c "import fastapi, uvicorn" >nul 2>&1
    if not errorlevel 1 (
        python launch_server.py
        pause
        exit /b 0
    )
)

echo.
echo  FH6 Telemetry : impossible de demarrer.
echo.
echo  Le plus simple - AUCUN Python necessaire :
echo    1. Telechargez FH6Telemetry.exe depuis la page Releases :
echo       https://github.com/OverFlow92/fh6-telemetry/releases
echo    2. Placez-le dans ce dossier et double-cliquez dessus
echo       ^(ou relancez START.bat^).
echo.
echo  Pour travailler sur le code : lancez INSTALL.bat ^(Python 3.11+ requis^).
echo.
pause
exit /b 1
