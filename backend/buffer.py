import time
from collections import deque
from .packet_format import Packet
from . import config


class RollingBuffer:
    def __init__(self, maxlen: int = config.BUFFER_SIZE):
        self._buf: deque[Packet] = deque(maxlen=maxlen)
        self._last_push: float = 0.0   # monotonic seconds
        self._last_real_push: float = 0.0   # dernier paquet venu du jeu (pas de la démo)
        self._last_was_demo: bool = False
        self.total_received: int = 0

    def push(self, pkt: Packet, demo: bool = False) -> None:
        self._buf.append(pkt)
        now = time.monotonic()
        self._last_push = now
        self._last_was_demo = demo
        if not demo:
            self._last_real_push = now
        self.total_received += 1

    def real_fresh(self, timeout_s: float = 1.0) -> bool:
        """True si un vrai paquet (UDP du jeu) est arrivé dans les dernières secondes."""
        return self._last_real_push > 0 and (time.monotonic() - self._last_real_push) < timeout_s

    def is_demo(self) -> bool:
        """True si les données actuellement affichées viennent du mode démo."""
        return self._last_was_demo and self.is_fresh()

    def is_fresh(self, timeout_s: float = 2.0) -> bool:
        """True if a packet was received within the last timeout_s seconds."""
        return self._last_push > 0 and (time.monotonic() - self._last_push) < timeout_s

    def latest(self) -> Packet | None:
        return self._buf[-1] if self._buf else None

    def last_n(self, n: int) -> list[Packet]:
        buf = self._buf
        start = max(0, len(buf) - n)
        return list(buf)[start:]

    def __len__(self) -> int:
        return len(self._buf)

    def clear(self) -> None:
        self._buf.clear()


# Singleton shared across the app
buffer = RollingBuffer()
