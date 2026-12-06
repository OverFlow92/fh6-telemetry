# -*- mode: python ; coding: utf-8 -*-
# Build: pyinstaller fh6_telemetry.spec
from PyInstaller.utils.hooks import collect_all

datas = [("frontend", "frontend")]
binaries = []
hiddenimports = []

for pkg in ("uvicorn", "fastapi", "websockets"):
    d, b, h = collect_all(pkg)
    datas += d
    binaries += b
    hiddenimports += h

a = Analysis(
    ["desktop_app.py"],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["httpx", "pytest"],   # outils de test : inutiles dans l'exécutable
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="FH6Telemetry",
    icon="frontend/assets/fh6-telemetry.ico",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
