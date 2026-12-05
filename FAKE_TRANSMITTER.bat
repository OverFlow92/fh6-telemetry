@echo off
title FH6 Telemetry - Fake Transmitter
cd /d "%~dp0"

:: Utiliser le Python du venv si disponible, sinon Python systeme
if exist ".venv\Scripts\python.exe" (
    set PYTHON=.venv\Scripts\python.exe
) else (
    set PYTHON=python
)

echo.
echo  Fake Transmitter FH6
echo  --------------------
echo  Simule les donnees UDP du jeu (127.0.0.1:5300)
echo  Le serveur doit deja etre lance (START.bat)
echo.
echo  Options :
echo    [1] Session infinie    (Ctrl+C pour arreter)
echo    [2] Session 30 s
echo    [3] Session 60 s
echo    [4] Session 5 min
echo.

set /p choix="Ton choix (1-4) : "

if "%choix%"=="1" (
    echo.
    echo  Demarrage session infinie...
    %PYTHON% -m tools.fake_transmitter --hz 60
)
if "%choix%"=="2" (
    echo.
    echo  Demarrage session 30 s...
    %PYTHON% -m tools.fake_transmitter --hz 60 --duration 30
)
if "%choix%"=="3" (
    echo.
    echo  Demarrage session 60 s...
    %PYTHON% -m tools.fake_transmitter --hz 60 --duration 60
)
if "%choix%"=="4" (
    echo.
    echo  Demarrage session 5 min...
    %PYTHON% -m tools.fake_transmitter --hz 60 --duration 300
)

pause
