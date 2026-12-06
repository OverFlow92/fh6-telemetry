"""WebSocket broadcast hub.

Chaque envoi est une tâche asyncio indépendante (fire-and-forget).
Un client lent ou mort ne bloque JAMAIS les autres clients ni la boucle principale.
"""
import asyncio
import json
import logging

from fastapi import WebSocket, WebSocketDisconnect
from . import config
from .buffer import buffer

log = logging.getLogger(__name__)

_clients: set[WebSocket] = set()
_lock = asyncio.Lock()

# Timeout par envoi individuel.
# Si un client ne consomme pas son message en 1.5 s il est considéré mort.
_SEND_TIMEOUT = 1.5


async def connect(ws: WebSocket) -> None:
    await ws.accept()
    async with _lock:
        _clients.add(ws)
    log.info("WS client connecté (total=%d)", len(_clients))
    try:
        while True:
            # Absorbe les pings keepalive et tout autre message entrant du client
            await ws.receive_text()
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        async with _lock:
            _clients.discard(ws)
        log.info("WS client déconnecté (total=%d)", len(_clients))


async def _send_or_drop(ws: WebSocket, payload: str) -> None:
    """Envoi fire-and-forget avec timeout.  Retire le client si l'envoi échoue."""
    try:
        await asyncio.wait_for(ws.send_text(payload), timeout=_SEND_TIMEOUT)
    except Exception:
        async with _lock:
            _clients.discard(ws)
        log.debug("WS client retiré (envoi échoué / timeout)")


async def broadcast_loop() -> None:
    interval = 1.0 / config.WS_RATE_HZ
    _was_fresh = False
    # Référence de temps pour maintenir la cadence même si une itération est longue
    t_next = asyncio.get_event_loop().time() + interval

    while True:
        try:
            # Attendre le prochain tick sans dériver
            now = asyncio.get_event_loop().time()
            await asyncio.sleep(max(0.0, t_next - now))
            t_next += interval

            fresh = buffer.is_fresh()
            pkt   = buffer.latest()
            if pkt is None:
                continue

            if fresh:
                _was_fresh = True
                data = pkt.to_dashboard_dict()
                if buffer.is_demo():
                    data["demo"] = True
                payload = json.dumps(data)
            elif _was_fresh:
                # Un seul heartbeat "déconnecté" pour que le UI réagisse immédiatement
                _was_fresh = False
                payload = json.dumps({"connected": False})
            else:
                continue   # pas de données, rester silencieux

            async with _lock:
                clients = list(_clients)

            # Lancer un envoi indépendant par client — la boucle n'attend pas leur résultat.
            # Chaque tâche a son propre timeout ; un client mort est retiré sans impacter les autres.
            for ws in clients:
                asyncio.ensure_future(_send_or_drop(ws, payload))

        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("broadcast_loop: erreur inattendue — reprise dans 1 s")
            await asyncio.sleep(1)
            t_next = asyncio.get_event_loop().time() + interval
