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
import tkinter.font as tkfont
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


# Charte OverFlow92 (accent FH6 : vert piste) — mêmes couleurs que le dashboard
BG, PANEL, BORDER = "#04101C", "#0A1C2E", "#2A6A94"
TEXT, DIM = "#EAF6FF", "#9CBCD2"
HOLO, GOLD, GOOD = "#4CC9FF", "#F5B53C", "#7EE06A"


def _register_fonts() -> None:
    """Enregistre Share Tech Mono (police embarquée, licence OFL) pour cette fenêtre uniquement."""
    try:
        import ctypes
        from backend.paths import resource_root
        font = resource_root() / "frontend" / "fonts" / "ShareTechMono-Regular.ttf"
        if font.exists():
            ctypes.windll.gdi32.AddFontResourceExW(str(font), 0x10, 0)   # FR_PRIVATE
    except Exception:
        pass


class DesktopApp:
    def __init__(self):
        self.ip = local_ip()
        self._server = None
        self._server_thread = None

        _register_fonts()
        self.root = tk.Tk()
        self.root.title("FH6 Telemetry")
        self.root.configure(bg=BG)
        self.root.resizable(False, False)
        self.root.protocol("WM_DELETE_WINDOW", self.quit)
        families = set(tkfont.families())
        self._mono = "Share Tech Mono" if "Share Tech Mono" in families else "Consolas"
        self._build_ui()

    def _button(self, parent, text, command, primary=False):
        bg, fg = (HOLO, BG) if primary else ("#112A42", TEXT)
        btn = tk.Button(
            parent, text=text, command=command, font=("Segoe UI", 9, "bold"),
            bg=bg, fg=fg, activebackground=GOLD, activeforeground=BG,
            relief="flat", bd=0, padx=12, pady=7, cursor="hand2",
            highlightthickness=1, highlightbackground=BORDER,
        )
        return btn

    def _build_ui(self):
        pad = {"padx": 16, "pady": 4}

        header = tk.Frame(self.root, bg=BG)
        header.grid(row=0, column=0, columnspan=2, sticky="w", padx=16, pady=(14, 8))
        try:
            from backend.paths import resource_root
            logo = tk.PhotoImage(file=str(resource_root() / "frontend" / "assets" / "logo-256.png"))
            self._logo = logo.subsample(5)          # 256 px -> ~51 px
            self.root.iconphoto(True, logo.subsample(4))   # icône de la fenêtre / barre des tâches
            tk.Label(header, image=self._logo, bg=BG).pack(side="left", padx=(0, 12))
        except Exception:
            pass
        title = tk.Frame(header, bg=BG)
        title.pack(side="left")
        tk.Label(title, text="FH6 TELEMETRY", font=("Segoe UI", 14, "bold"), bg=BG, fg=TEXT).pack(anchor="w")
        tk.Label(title, text="OVERFLOW92", font=("Segoe UI", 8, "bold"), bg=BG, fg=GOOD).pack(anchor="w")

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
            tk.Label(self.root, text=label.upper(), font=("Segoe UI", 8, "bold"), bg=BG, fg=DIM).grid(
                row=i, column=0, sticky="w", **pad
            )
            val = tk.Label(self.root, text="—", font=(self._mono, 11), bg=BG, fg=TEXT)
            val.grid(row=i, column=1, sticky="w", **pad)
            self._vals[key] = val

        btns = tk.Frame(self.root, bg=BG)
        btns.grid(row=len(rows) + 1, column=0, columnspan=2, pady=(12, 8), padx=16, sticky="ew")
        self._button(btns, "Ouvrir le dashboard", self.open_dashboard, primary=True).pack(
            side="left", expand=True, fill="x", padx=(0, 8)
        )
        self._button(btns, "Quitter", self.quit).pack(side="right")

        self._demo_btn = self._button(
            self.root, "Activer le mode démo (données simulées)", self.toggle_demo
        )
        self._demo_btn.grid(row=len(rows) + 2, column=0, columnspan=2, padx=16, pady=(0, 6), sticky="ew")
        tk.Label(
            self.root,
            text="Le mode démo anime le dashboard pour le régler avant de jouer." + chr(10) +
                 "Il s'efface tout seul dès que le jeu envoie des données," + chr(10) +
                 "et n'enregistre aucune session.",
            font=("Segoe UI", 8), bg=BG, fg=DIM, justify="left",
        ).grid(row=len(rows) + 3, column=0, columnspan=2, padx=16, pady=(0, 14), sticky="w")

        self._vals["ip"].config(text=self.ip)
        self._vals["udp"].config(text=str(config.UDP_PORT))
        self._vals["http"].config(text=str(config.HTTP_PORT))
        self._vals["url"].config(text=f"http://{self.ip}:{config.HTTP_PORT}/dashboard.html", fg=HOLO)
        self._vals["srv"].config(text="● En ligne", fg=GOOD)

    def start_server(self):
        cfg = uvicorn.Config(app, host=config.HTTP_HOST, port=config.HTTP_PORT, log_level="warning")
        self._server = uvicorn.Server(cfg)
        self._server_thread = threading.Thread(target=self._server.run, daemon=True)
        self._server_thread.start()

    def toggle_demo(self):
        if demo.running:
            demo.stop()
            self._demo_btn.config(text="Activer le mode démo (données simulées)", bg="#112A42", fg=TEXT)
        else:
            demo.start()
            self._demo_btn.config(text="Arrêter le mode démo", bg=GOLD, fg=BG)

    def open_dashboard(self):
        webbrowser.open(f"http://localhost:{config.HTTP_PORT}/dashboard.html")

    def poll_status(self):
        if buffer.is_demo():
            self._vals["data"].config(text="● MODE DÉMO (simulé)", fg=GOLD)
        elif buffer.is_fresh():
            self._vals["data"].config(
                text=f"● Connecté ({buffer.total_received} paquets)", fg=GOOD
            )
        else:
            self._vals["data"].config(text="○ En attente de données…", fg=DIM)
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
