"""Unit tests for the rolling buffer."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.buffer import RollingBuffer
from backend.packet_format import Packet


def _dummy_packet(ts: int = 0) -> Packet:
    zeros = [0] * 80  # enough for all fields
    # Build with struct then parse to get a real Packet
    from backend.packet_format import FIELDS, PACKET_STRUCT
    vals = {f: 0 for f in FIELDS}
    vals["timestamp_ms"] = ts
    vals["is_race_on"] = 1
    data = PACKET_STRUCT.pack(*[vals[f] for f in FIELDS])
    from backend.packet_parser import parse
    return parse(data)


def test_empty_buffer():
    buf = RollingBuffer(maxlen=10)
    assert buf.latest() is None
    assert len(buf) == 0


def test_push_and_latest():
    buf = RollingBuffer(maxlen=10)
    p = _dummy_packet(ts=42)
    buf.push(p)
    assert buf.latest().timestamp_ms == 42
    assert len(buf) == 1


def test_maxlen_respected():
    buf = RollingBuffer(maxlen=5)
    for i in range(10):
        buf.push(_dummy_packet(ts=i))
    assert len(buf) == 5
    assert buf.latest().timestamp_ms == 9


def test_last_n():
    buf = RollingBuffer(maxlen=20)
    for i in range(10):
        buf.push(_dummy_packet(ts=i))
    last3 = buf.last_n(3)
    assert len(last3) == 3
    assert [p.timestamp_ms for p in last3] == [7, 8, 9]


def test_clear():
    buf = RollingBuffer(maxlen=10)
    buf.push(_dummy_packet())
    buf.clear()
    assert len(buf) == 0
    assert buf.latest() is None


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
