"""
Lanceur FH6 Telemetry.

- Ouvre le port 8000 dans le pare-feu Windows au démarrage.
- Ferme ce port à l'arrêt (Ctrl+C ou fermeture de fenêtre).
- Si pas admin, relance lui-même avec élévation UAC.
"""
import ctypes
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent
RULE_NAME = "FH6 Telemetry"
PORT = 8000


# ─── Admin check ────────────────────────────────────────────────────────────

def is_admin() -> bool:
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def relaunch_as_admin() -> None:
    """Relance ce script avec droits admin (prompt UAC)."""
    script = str(Path(__file__).resolve())
    # ShellExecuteW : verb="runas" → UAC
    ret = ctypes.windll.shell32.ShellExecuteW(
        None, "runas", sys.executable, f'"{script}"', str(ROOT), 1
    )
    if ret <= 32:
        print("Elévation UAC refusée ou impossible.")
    sys.exit()


# ─── Firewall ────────────────────────────────────────────────────────────────

def rule_exists() -> bool:
    r = subprocess.run(
        ["netsh", "advfirewall", "firewall", "show", "rule", f"name={RULE_NAME}"],
        capture_output=True,
    )
    return r.returncode == 0


def open_port() -> bool:
    """Ajoute la règle pare-feu. Retourne True si créée, False si déjà présente."""
    if rule_exists():
        print(f"  Pare-feu : règle '{RULE_NAME}' déjà présente — port {PORT} ouvert.")
        return False
    subprocess.run(
        [
            "netsh", "advfirewall", "firewall", "add", "rule",
            f"name={RULE_NAME}",
            "dir=in", "action=allow", "protocol=tcp",
            f"localport={PORT}",
        ],
        check=True,
        capture_output=True,
    )
    print(f"  Pare-feu : port {PORT} ouvert  ✓")
    return True


def close_port() -> None:
    subprocess.run(
        ["netsh", "advfirewall", "firewall", "delete", "rule", f"name={RULE_NAME}"],
        capture_output=True,
    )
    print(f"\n  Pare-feu : port {PORT} fermé  ✓")


# ─── Main ────────────────────────────────────────────────────────────────────

def main() -> None:
    if not is_admin():
        print("  Droits administrateur requis pour gérer le pare-feu.")
        print("  Relancement avec élévation UAC…")
        relaunch_as_admin()

    print()
    print("  ██████╗ ██╗  ██╗ ██████╗     Telemetry")
    print(" ██╔════╝ ██║  ██║██╔════╝     Serveur")
    print(" ██║████╗ ███████║███████╗     localhost:8000")
    print(" ██║   ██║██╔══██║██╔═══██╗")
    print("  ██████╔╝██║  ██║╚██████╔╝")
    print("   ╚═════╝ ╚═╝  ╚═╝ ╚═════╝")
    print()
    print(f"  Dashboard  : http://localhost:{PORT}/dashboard.html")
    print(f"  Sessions   : http://localhost:{PORT}/sessions.html")
    print()

    os.chdir(ROOT)
    rule_created = open_port()

    print("  Démarrage du serveur…")
    print("  Ctrl+C pour arrêter.\n")

    try:
        subprocess.run([sys.executable, "-m", "backend.main"])
    except KeyboardInterrupt:
        pass
    finally:
        if rule_created:
            close_port()
        else:
            print("\n  (Règle pare-feu conservée — elle existait avant le lancement.)")
        print("  Serveur arrêté. À bientôt !\n")


if __name__ == "__main__":
    main()
