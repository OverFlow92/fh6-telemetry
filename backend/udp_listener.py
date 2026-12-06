"""Async UDP listener.

Binds on UDP_HOST:UDP_PORT, parses each incoming packet,
pushes valid packets into the rolling buffer.
"""
import asyncio
import logging
from . import config
from .buffer import buffer
from .packet_parser import parse
from .session_recorder import recorder

log = logging.getLogger(__name__)


class _UDPProtocol(asyncio.DatagramProtocol):
    def datagram_received(self, data: bytes, addr: tuple) -> None:
        pkt = parse(data)
        if pkt is not None:
            buffer.push(pkt)  # paquet réel : la démo se met en retrait
            recorder.record(data, pkt)

    def error_received(self, exc: Exception) -> None:
        log.warning("UDP error: %s", exc)


async def start_listener() -> None:
    loop = asyncio.get_running_loop()
    log.info("UDP listener on %s:%d", config.UDP_HOST, config.UDP_PORT)
    await loop.create_datagram_endpoint(
        _UDPProtocol,
        local_addr=(config.UDP_HOST, config.UDP_PORT),
    )
