"""Résolution des chemins — gère le mode "exécutable gelé" (PyInstaller).

En dev, tout est relatif à la racine du projet (parent de backend/).
En .exe (--onefile), les ressources groupées (frontend/) sont extraites dans
un dossier temporaire (sys._MEIPASS) qui disparaît à la fermeture — mais les
données utilisateur (base SQLite) doivent survivre aux redémarrages, donc on
les place à côté de l'exécutable plutôt que dans ce dossier temporaire.
"""
import sys
from pathlib import Path

_DEV_ROOT = Path(__file__).parent.parent


def resource_root() -> Path:
    """Racine des ressources groupées en lecture seule (frontend/)."""
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS)
    return _DEV_ROOT


def app_data_root() -> Path:
    """Racine des données persistantes (base SQLite) — à côté de l'exe."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).parent
    return _DEV_ROOT
