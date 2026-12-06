"""Mode démo : alimente le buffer, se met en retrait devant les vrais paquets, n'enregistre rien."""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.buffer import RollingBuffer, buffer
from backend.demo import DemoFeeder, demo
from backend.packet_parser import parse
from tools.fake_transmitter import make_packet


def test_buffer_distinguishes_demo_from_real():
    b = RollingBuffer(maxlen=10)
    pkt = parse(make_packet(1.0, 1000))
    assert not b.is_demo() and not b.real_fresh()
    b.push(pkt, demo=True)
    assert b.is_demo() and not b.real_fresh()
    b.push(pkt)  # paquet réel
    assert b.real_fresh() and not b.is_demo()


def test_demo_feeds_buffer_then_yields_to_real_packets():
    d = DemoFeeder()
    start_total = buffer.total_received
    d.start()
    try:
        time.sleep(0.4)
        assert d.running
        assert buffer.total_received > start_total + 5
        assert buffer.is_demo()

        buffer.push(parse(make_packet(2.0, 2000)))      # un vrai paquet arrive
        before = buffer.total_received
        time.sleep(0.4)
        assert buffer.total_received - before <= 1      # la démo n'écrit plus
        assert not buffer.is_demo()
    finally:
        d.stop()
    assert not d.running


def test_demo_does_not_use_the_recorder():
    from backend.session_recorder import recorder
    calls = []
    original = recorder.record
    recorder.record = lambda *a, **k: calls.append(a)
    try:
        demo.start()
        time.sleep(0.3)
    finally:
        demo.stop()
        recorder.record = original
    assert calls == []
