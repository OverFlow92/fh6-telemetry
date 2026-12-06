"""Mode démo : données simulées pour configurer le dashboard sans lancer le jeu.

Les faux paquets sont injectés directement dans le buffer temps réel :
  - ils ne passent PAS par l'enregistreur → aucune fausse session dans la base ;
  - dès qu'un vrai paquet UDP arrive du jeu, la démo se met en retrait toute seule
    (elle reste « activée » mais n'écrit plus tant que le jeu envoie des données).
"""
import threading
import time

from .buffer import buffer
from .packet_parser import parse

HZ = 60


class DemoFeeder:
    def __init__(self) -> None:
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    @property
    def running(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    def start(self) -> None:
        if self.running:
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="fh6-demo", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=2)
        self._thread = None

    def _run(self) -> None:
        from tools.fake_transmitter import make_packet  # import tardif : outil partagé avec le faux émetteur

        start = time.time()
        interval = 1.0 / HZ
        t_next = time.monotonic()
        while not self._stop.is_set():
            if not buffer.real_fresh():
                t = time.time() - start
                pkt = parse(make_packet(t, int(t * 1000)))
                if pkt is not None:
                    buffer.push(pkt, demo=True)
            t_next += interval
            delay = t_next - time.monotonic()
            if delay > 0:
                self._stop.wait(delay)
            else:
                t_next = time.monotonic()


demo = DemoFeeder()
