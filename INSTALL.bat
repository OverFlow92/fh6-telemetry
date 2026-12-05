@echo off
setlocal enabledelayedexpansion
title FH6 Telemetry - Installation
cd /d "%~dp0"

echo.
echo  ============================================
echo   FH6 Telemetry - Installation automatique
echo  ============================================
echo.

:: ── 1. Verifier Python ──────────────────────────────────────────────────────
:: Python peut etre absent du PATH alors que le lanceur "py" est installe.
set "PYCMD=python"
python --version >nul 2>&1
if errorlevel 1 (
    set "PYCMD=py -3"
    py -3 --version >nul 2>&1
    if errorlevel 1 (
        echo.
        echo  [INFO] Python n'est pas installe ^(ou pas dans le PATH^).
        echo.
        echo  Vous n'avez PAS besoin de Python pour utiliser FH6 Telemetry :
        echo    telechargez simplement FH6Telemetry.exe depuis la page Releases
        echo    https://github.com/OverFlow92/fh6-telemetry/releases
        echo    puis double-cliquez dessus.
        echo.
        echo  Python 3.11+ n'est utile que pour travailler sur le code :
        echo    https://www.python.org/downloads/  ^(cocher "Add Python to PATH"^)
        echo.
        pause
        exit /b 1
    )
)

for /f "tokens=2" %%v in ('%PYCMD% --version 2^>^&1') do set PY_VER=%%v
echo  Python detecte : %PY_VER%

:: Verifier version minimale (3.11+)
for /f "tokens=1,2 delims=." %%a in ("%PY_VER%") do (
    set PY_MAJOR=%%a
    set PY_MINOR=%%b
)
if %PY_MAJOR% LSS 3 (
    echo  [ERREUR] Python 3.11 minimum requis (detecte : %PY_VER%)
    pause
    exit /b 1
)
if %PY_MAJOR% EQU 3 if %PY_MINOR% LSS 11 (
    echo  [ERREUR] Python 3.11 minimum requis (detecte : %PY_VER%)
    pause
    exit /b 1
)

:: ── 2. Creer l'environnement virtuel ────────────────────────────────────────
echo.
if exist ".venv\Scripts\python.exe" (
    echo  Environnement virtuel existant detecte.
    echo  Mise a jour des dependances...
) else (
    echo  Creation de l'environnement virtuel (.venv^)...
    %PYCMD% -m venv .venv
    if errorlevel 1 (
        echo.
        echo  [ERREUR] Impossible de creer l'environnement virtuel.
        echo  Essayez : pip install virtualenv  puis relancez INSTALL.bat
        pause
        exit /b 1
    )
    echo  Environnement virtuel cree.
)

:: ── 3. Mettre a jour pip (silencieux) ───────────────────────────────────────
echo.
echo  Mise a jour de pip...
.venv\Scripts\python.exe -m pip install --upgrade pip -q

:: ── 4. Installer les dependances ────────────────────────────────────────────
echo.
echo  Installation des dependances (fastapi, uvicorn, pydantic^)...
echo.
.venv\Scripts\pip install -r requirements.txt
if errorlevel 1 (
    echo.
    echo  [ERREUR] L'installation des dependances a echoue.
    echo  Verifiez votre connexion internet et relancez INSTALL.bat
    pause
    exit /b 1
)

:: ── 5. Creer le dossier de donnees ──────────────────────────────────────────
if not exist "data" (
    mkdir data
    echo.
    echo  Dossier "data" cree (base de donnees des sessions^).
)

:: ── Succes ───────────────────────────────────────────────────────────────────
echo.
echo  ============================================
echo   Installation terminee avec succes !
echo  ============================================
echo.
echo  Etapes suivantes :
echo    1. Lancez START.bat  pour demarrer le serveur
echo    2. Ouvrez le dashboard via OUVRIR_DASHBOARD.bat
echo       (ou allez sur http://localhost:8000/dashboard.html^)
echo    3. Dans Forza Horizon 6 :
echo         Parametres - HUD et gameplay - Data Out
echo           Data Out         : ON
echo           Data Out IP      : 127.0.0.1
echo           Data Out Port    : 5300
echo.
pause
