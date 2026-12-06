"""Point d'entrée "application bureau" — fenêtre de statut + serveur intégré.

Lancé en dev (python desktop_app.py) ou empaqueté en .exe via PyInstaller
(voir fh6_telemetry.spec / BUILD_EXE.bat). Le serveur FastAPI tourne dans un
thread d'arrière-plan ; tkinter reste sur le thread principal.
"""
import os
import sys

# En .exe "windowed" (--noconsole) il n'y a pas de console : sys.stdout et
# sys.stderr valent None. uvicorn (et logging.StreamHandler) plantent dès
# qu'ils essaient d'écrire ou d'appeler isatty() dessus — on les redirige
# vers le néant avant tout autre import.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w")

import socket
import threading
import tkinter as tk
import webbrowser

import uvicorn

from backend import config
from backend.buffer import buffer
from backend.demo import demo
from backend.main import app


def local_ip() -> str:
    """Heuristique simple : l'IP de l'interface utilisée pour sortir vers le
    réseau. Utile pour configurer 'Data Out' dans FH6 quand le jeu tourne sur
    une autre machine (PC ou Xbox) que le dashboard."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


class DesktopApp:
    def __init__(self):
        self.ip = local_ip()
        self._server = None
        self._server_thread = None

        self.root = tk.Tk()
        self.root.title("FH6 Telemetry")
        self.root.resizable(False, False)
        self.root.protocol("WM_DELETE_WINDOW", self.quit)
        self._build_ui()

    def _build_ui(self):
        pad = {"padx": 14, "pady": 4}

        tk.Label(self.root, text="FH6 TELEMETRY", font=("Segoe UI", 12, "bold")).grid(
            row=0, column=0, columnspan=2, pady=(12, 8), padx=14, sticky="w"
        )

        rows = [
            ("Serveur",       "srv"),
            ("Adresse IP",    "ip"),
            ("Port UDP",      "udp"),
            ("Port HTTP",     "http"),
            ("Dashboard",     "url"),
            ("Données Forza", "data"),
        ]
        self._vals = {}
        for i, (label, key) in enumerate(rows, start=1):
            tk.Label(self.root, text=label, font=("Segoe UI", 9), fg="#666").grid(
                row=i, column=0, sticky="w", **pad
            )
            val = tk.Label(self.root, text="—", font=("Consolas", 10, "bold"))
            val.grid(row=i, column=1, sticky="w", **pad)
            self._vals[key] = val

        btns = tk.Frame(self.root)
        btns.grid(row=len(rows) + 1, column=0, columnspan=2, pady=(10, 14), padx=14, sticky="ew")
        tk.Button(btns, text="Ouvrir le dashboard", command=self.open_dashboard).pack(
            side="left", expand=True, fill="x", padx=(0, 6)
        )
        tk.Button(btns, text="Quitter", command=self.quit).pack(side="right")

        self._demo_btn = tk.Button(
            self.root, text="Activer le mode démo (données simulées)", command=self.toggle_demo
        )
        self._demo_btn.grid(row=len(rows) + 2, column=0, columnspan=2, padx=14, pady=(0, 6), sticky="ew")
        tk.Label(
            self.root,
            text="Le mode démo anime le dashboard pour le régler avant de jouer." + chr(10) +
                 "Il s'efface tout seul dès que le jeu envoie des données," + chr(10) +
                 "et n'enregistre aucune session.",
            font=("Segoe UI", 8), fg="#666", justify="left",
        ).grid(row=len(rows) + 3, column=0, columnspan=2, padx=14, pady=(0, 12), sticky="w")

        self._vals["ip"].config(text=self.ip)
        self._vals["udp"].config(text=str(config.UDP_PORT))
        self._vals["http"].config(text=str(config.HTTP_PORT))
        self._vals["url"].config(text=f"http://{self.ip}:{config.HTTP_PORT}/dashboard.html")
        self._vals["srv"].config(text="● En ligne", fg="#1a9e3f")

    def start_server(self):
        cfg = uvicorn.Config(app, host=config.HTTP_HOST, port=config.HTTP_PORT, log_level="warning")
        self._server = uvicorn.Server(cfg)
        self._server_thread = threading.Thread(target=self._server.run, daemon=True)
        self._server_thread.start()

    def toggle_demo(self):
        if demo.running:
            demo.stop()
            self._demo_btn.config(text="Activer le mode démo (données simulées)")
        else:
            demo.start()
            self._demo_btn.config(text="Arrêter le mode démo")

    def open_dashboard(self):
        webbrowser.open(f"http://localhost:{config.HTTP_PORT}/dashboard.html")

    def poll_status(self):
        if buffer.is_demo():
            self._vals["data"].config(text="● MODE DÉMO (simulé)", fg="#c07a00")
        elif buffer.is_fresh():
            self._vals["data"].config(
                text=f"● Connecté ({buffer.total_received} paquets)", fg="#1a9e3f"
            )
        else:
            self._vals["data"].config(text="○ En attente de données…", fg="#999")
        self.root.after(500, self.poll_status)

    def quit(self):
        demo.stop()
        if self._server is not None:
            self._server.should_exit = True
            if self._server_thread is not None:
                self._server_thread.join(timeout=3)
        self.root.destroy()

    def run(self):
        self.start_server()
        if "--demo" in sys.argv:          # raccourci : FH6Telemetry.exe --demo
            self.toggle_demo()
        self.root.after(300, self.poll_status)
        self.root.mainloop()


if __name__ == "__main__":
    DesktopApp().run()
