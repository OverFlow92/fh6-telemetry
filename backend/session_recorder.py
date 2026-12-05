"""Session recorder — queue-based, entièrement non-bloquant.

Architecture :
  datagram_received() (sync, event loop)
      → record()  ← met juste le paquet dans une asyncio.Queue, SANS appel DB

  _record_loop()  (async task)
      → _process() → tous les appels SQLite via run_in_executor()

  _flush_loop()   (async task)
      → flush batch + timeout inactivité → tous les appels SQLite via run_in_executor()

Ainsi, SQLite ne bloque JAMAIS l'event loop → plus de gelée UDP ni WebSocket.
"""
import asyncio
import logging
import time

from . import config, db
from .packet_format import Packet

log = logging.getLogger(__name__)

# Nombre de paquets race-off consécutifs avant de fermer la session (≈ 1 s à 60 Hz)
_RACE_OFF_GRACE = 60


class Recorder:
    def __init__(self):
        self.session_id: int | None = None
        self.session_start_ts: int  = 0
        self.session_start_t_ms: int = 0
        self.last_t_ms: int         = 0
        self.packet_count: int      = 0

        self._batch: list[tuple[int, bytes]] = []
        self._race_off_streak: int  = 0
        self._last_lap_no: int | None = None
        self._lap_start_t_ms: int   = 0
        self._last_packet_wall: float = 0.0

        # Queue FIFO : les paquets UDP y sont déposés par record() et
        # consommés par _record_loop() de façon asynchrone.
        self._queue: asyncio.Queue | None = None
        self._record_task: asyncio.Task | None = None
        self._flush_task: asyncio.Task | None  = None

    # ── Initialisation (appelée au démarrage du serveur) ──────────────────
    def start(self) -> None:
        db.init()
        loop = asyncio.get_event_loop()
        # Capacité : ~10 s à 60 Hz ; les paquets excédentaires sont silencieusement abandonnés
        self._queue = asyncio.Queue(maxsize=600)
        self._record_task = loop.create_task(self._record_loop())
        self._flush_task  = loop.create_task(self._flush_loop())
        log.info("Session recorder ready (async queue)")

    # ── API publique : appelée depuis datagram_received() (sync) ─────────
    def record(self, payload: bytes, pkt: Packet) -> None:
        """Non-bloquant : empile juste dans la queue."""
        if self._queue is None:
            return
        try:
            self._queue.put_nowait((payload, pkt))
        except asyncio.QueueFull:
            # On préfère perdre un paquet DB plutôt que bloquer l'event loop
            log.debug("Recorder queue full — packet dropped")

    # ── Worker async : consomme la queue ─────────────────────────────────
    async def _record_loop(self) -> None:
        while True:
            try:
                payload, pkt = await self._queue.get()
                await self._process(payload, pkt)
                self._queue.task_done()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("_record_loop: erreur inattendue")

    async def _process(self, payload: bytes, pkt: Packet) -> None:
        race_on = bool(pkt.is_race_on)
        if race_on:
            self._race_off_streak = 0
            if self.session_id is None:
                await self._open_session(pkt)
            self._append_packet(payload, pkt)
            await self._check_lap_boundary(pkt)
        else:
            if self.session_id is not None:
                self._race_off_streak += 1
                if self._race_off_streak >= _RACE_OFF_GRACE:
                    await self._close_session("race-off")

    # ── Flush périodique + timeout inactivité ─────────────────────────────
    async def _flush_loop(self) -> None:
        while True:
            await asyncio.sleep(config.DB_FLUSH_INTERVAL)
            try:
                await self._flush_batch()
                if (
                    self.session_id is not None
                    and self._last_packet_wall > 0
                    and (time.time() - self._last_packet_wall) > config.RECORDER_TIMEOUT_S
                ):
                    log.warning(
                        "Session %d : aucun paquet depuis >%ss — fermeture par inactivité",
                        self.session_id, config.RECORDER_TIMEOUT_S,
                    )
                    await self._close_session("timeout")
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("_flush_loop: erreur inattendue")

    # ── Helpers DB — tous via run_in_executor (SQLite jamais sur l'event loop) ──

    async def _open_session(self, pkt: Packet) -> None:
        loop = asyncio.get_running_loop()
        ts = int(time.time() * 1000)
        self.session_id = await loop.run_in_executor(
            None, db.create_session,
            ts, pkt.car_ordinal, pkt.car_class, pkt.car_pi,
        )
        self.session_start_ts    = ts
        self.session_start_t_ms  = pkt.timestamp_ms
        self.last_t_ms           = pkt.timestamp_ms
        self.packet_count        = 0
        self._batch.clear()
        self._last_lap_no        = pkt.lap_no
        self._lap_start_t_ms     = pkt.timestamp_ms
        log.info("Session %d ouverte (voiture=%d classe=%d pi=%d)",
                 self.session_id, pkt.car_ordinal, pkt.car_class, pkt.car_pi)

    def _append_packet(self, payload: bytes, pkt: Packet) -> None:
        self._batch.append((pkt.timestamp_ms, payload))
        self.last_t_ms          = pkt.timestamp_ms
        self.packet_count      += 1
        self._last_packet_wall  = time.time()

    async def _check_lap_boundary(self, pkt: Packet) -> None:
        if self._last_lap_no is None:
            self._last_lap_no    = pkt.lap_no
            self._lap_start_t_ms = pkt.timestamp_ms
            return
        if pkt.lap_no != self._last_lap_no and pkt.lap_no > self._last_lap_no:
            lap_ms = int(round(pkt.last_lap_time * 1000))
            if lap_ms > 0:
                sid   = self.session_id
                lapno = self._last_lap_no
                t0    = self._lap_start_t_ms
                t1    = pkt.timestamp_ms
                loop  = asyncio.get_running_loop()
                await loop.run_in_executor(None, db.insert_lap, sid, lapno, lap_ms, t0, t1)
                log.info("Session %d tour %d → %.3f s", sid, lapno, lap_ms / 1000)
            self._last_lap_no    = pkt.lap_no
            self._lap_start_t_ms = pkt.timestamp_ms

    async def _flush_batch(self) -> None:
        if not self.session_id or not self._batch:
            return
        batch = self._batch
        self._batch = []
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(
            None, db.insert_telemetry_batch, self.session_id, batch,
        )

    async def _close_session(self, reason: str = "") -> None:
        sid = self.session_id
        if sid is None:
            return
        self.session_id = None   # fermer en premier pour arrêter l'accumulation

        loop = asyncio.get_running_loop()

        # Vider le batch restant
        if self._batch:
            batch, self._batch = self._batch, []
            try:
                await loop.run_in_executor(None, db.insert_telemetry_batch, sid, batch)
            except Exception as e:
                log.warning("Flush final échoué : %s", e)

        duration = max(0, self.last_t_ms - self.session_start_t_ms)
        best     = await loop.run_in_executor(None, db.mark_best_lap, sid)
        ended_at = int(time.time() * 1000)
        await loop.run_in_executor(
            None, db.end_session, sid, ended_at, self.packet_count, duration, best,
        )
        log.info("Session %d fermée (%s — %d paquets, %.1f s, meilleur=%s)",
                 sid, reason or "?", self.packet_count, duration / 1000,
                 f"{best/1000:.3f}s" if best else "—")

        self._race_off_streak = 0
        self._last_lap_no     = None
        self.packet_count     = 0


# Singleton partagé
recorder = Recorder()
