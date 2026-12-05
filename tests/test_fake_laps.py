"""Le faux émetteur doit simuler des tours complets et cohérents."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.packet_parser import parse
from tools.fake_transmitter import lap_info, lap_time_s, make_packet


def test_lap_counter_increments_with_consistent_times():
    t1 = lap_time_s(1)
    no, cur, last, best = lap_info(t1 - 0.01)
    assert (no, last, best) == (1, 0.0, 0.0) and cur > 0
    no, cur, last, best = lap_info(t1 + 0.5)
    assert no == 2 and abs(last - t1) < 1e-9 and abs(best - t1) < 1e-9
    assert abs(cur - 0.5) < 1e-6
    t = t1 + lap_time_s(2) + lap_time_s(3) + 1.0
    no, cur, last, best = lap_info(t)
    assert no == 4 and abs(last - lap_time_s(3)) < 1e-9
    assert abs(best - min(lap_time_s(1), lap_time_s(2), lap_time_s(3))) < 1e-9


def test_packets_carry_lap_fields():
    pkt = parse(make_packet(lap_time_s(1) + 2.0, 1000))
    assert pkt.lap_no == 2
    assert abs(pkt.last_lap_time - lap_time_s(1)) < 1e-3
    assert abs(pkt.cur_lap_time - 2.0) < 1e-3
