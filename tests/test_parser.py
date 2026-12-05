"""Unit tests for the packet parser."""
import struct
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.packet_format import PACKET_STRUCT, FIELDS, PACKET_MIN_SIZE
from backend.packet_parser import parse


def _make_packet(**overrides) -> bytes:
    """Build a minimal valid packet with all zeros, applying overrides by field name."""
    values = {f: 0 for f in FIELDS}
    values.update(overrides)
    return PACKET_STRUCT.pack(*[values[f] for f in FIELDS])


def test_packet_size():
    data = _make_packet()
    assert len(data) == PACKET_MIN_SIZE


def test_parse_returns_none_on_short_data():
    assert parse(b"\x00" * 10) is None
    assert parse(b"") is None


def test_parse_basic_fields():
    data = _make_packet(
        is_race_on=1,
        timestamp_ms=123456,
        current_engine_rpm=5500.0,
        engine_max_rpm=8000.0,
        engine_idle_rpm=800.0,
        speed=50.0,
        gear=3,
        accel=200,
        brake=0,
        steer=45,
    )
    pkt = parse(data)
    assert pkt is not None
    assert pkt.is_race_on == 1
    assert pkt.timestamp_ms == 123456
    assert abs(pkt.current_engine_rpm - 5500.0) < 0.01
    assert abs(pkt.speed - 50.0) < 0.01
    assert pkt.gear == 3
    assert pkt.accel == 200
    assert pkt.steer == 45


def test_speed_kmh():
    data = _make_packet(speed=27.778)  # 100 km/h
    pkt = parse(data)
    assert abs(pkt.speed_kmh() - 100.0) < 0.1


def test_rpm_pct():
    data = _make_packet(engine_idle_rpm=800.0, engine_max_rpm=8800.0, current_engine_rpm=4800.0)
    pkt = parse(data)
    expected = (4800.0 - 800.0) / (8800.0 - 800.0)
    assert abs(pkt.rpm_pct() - expected) < 0.001


def test_parse_extra_byte_ignored():
    """Packets of 324 bytes (1 extra) should parse fine."""
    data = _make_packet(is_race_on=1, speed=20.0) + b"\x00"
    pkt = parse(data)
    assert pkt is not None
    assert pkt.is_race_on == 1


def test_parse_323_and_324_bytes():
    """La structure décodée fait 323 octets ; un paquet de 324 octets est accepté (octet final ignoré)."""
    base = _make_packet(is_race_on=1, gear=4, steer=-20)
    assert len(base) == 323
    for data in (base, base + bytes([0]), base + bytes([255])):
        pkt = parse(data)
        assert pkt is not None
        assert (pkt.is_race_on, pkt.gear, pkt.steer) == (1, 4, -20)
    assert parse(base[:-1]) is None  # 322 octets : trop court


def test_fh6_specific_fields():
    data = _make_packet(car_group=3, smashable_vel_diff=1.5, smashable_mass=1200.0)
    pkt = parse(data)
    assert pkt.car_group == 3
    assert abs(pkt.smashable_vel_diff - 1.5) < 0.001
    assert abs(pkt.smashable_mass - 1200.0) < 0.01


def test_dashboard_dict_has_required_keys():
    data = _make_packet(is_race_on=1, speed=30.0, current_engine_rpm=4000.0)
    pkt = parse(data)
    d = pkt.to_dashboard_dict()
    for key in ("speed_kmh", "rpm", "gear", "throttle", "brake", "g_lat", "g_lon",
                "susp", "tire_temp", "tire_slip", "pos", "lap", "lap_cur"):
        assert key in d, f"Missing key: {key}"


if __name__ == "__main__":
    import traceback
    tests = [v for k, v in globals().items() if k.startswith("test_")]
    passed = failed = 0
    for fn in tests:
        try:
            fn()
            print(f"  OK {fn.__name__}")
            passed += 1
        except Exception as e:
            print(f"  FAIL {fn.__name__}: {e}")
            traceback.print_exc()
            failed += 1
    print(f"\n{passed} passed, {failed} failed")
