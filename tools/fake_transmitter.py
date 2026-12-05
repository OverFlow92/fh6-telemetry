"""
Fake FH6 UDP transmitter — pour dev sans le jeu lancé.

Usage:
    python -m tools.fake_transmitter [--host 127.0.0.1] [--port 5300] [--hz 60]
"""
import argparse
import math
import socket
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from backend.packet_format import PACKET_STRUCT, FIELDS


LAP_BASE_S = 20.0   # durée d'un tour simulé (courte, pour voir des tours en quelques secondes)


def lap_time_s(n: int) -> float:
    """Durée simulée du tour n (n >= 1) : 20,0 à 21,5 s, déterministe."""
    return LAP_BASE_S + 1.5 * abs(math.sin(n * 2.3))


def lap_info(t: float) -> tuple[int, float, float, float]:
    """Retourne (lap_no, cur_lap_time, last_lap_time, best_lap_time) à l'instant t.

    Comme dans le jeu : last/best valent 0 avant le premier tour terminé.
    """
    n, start = 1, 0.0
    last = best = 0.0
    while t >= start + lap_time_s(n):
        last = lap_time_s(n)
        best = last if best == 0.0 else min(best, last)
        start += last
        n += 1
    return n, t - start, last, best


def make_packet(t: float, ts_ms: int) -> bytes:
    """Synthetic telemetry that looks like a car going round a circuit."""
    throttle = int(180 + 75 * math.sin(t * 0.4))
    throttle = max(0, min(255, throttle))
    brake = int(40 * max(0.0, -math.sin(t * 0.4)))
    speed = 30.0 + 25.0 * math.sin(t * 0.3)          # m/s ≈ 108–198 km/h
    rpm = 3000.0 + 4500.0 * (0.5 + 0.5 * math.sin(t * 0.8))
    gear = max(1, min(8, int(speed / 7) + 1))          # gear 1–8 (FH6: 0=N, 1=1st, 2=2nd…)
    steer      = int(60 * math.sin(t * 0.2))
    drift_sim  = 0.18 * math.sin(t * 0.25)     # ±0.18 rad ≈ ±10° dérive simulée

    lap_no, cur_lap, last_lap, best_lap = lap_info(t)

    v = {f: 0 for f in FIELDS}
    v.update({
        "is_race_on": 1,
        "timestamp_ms": ts_ms,
        "engine_max_rpm": 8500.0,
        "engine_idle_rpm": 800.0,
        "current_engine_rpm": rpm,
        "accel_x": 3.0 * math.sin(t * 0.2),
        "accel_y": -2.0 * math.cos(t * 0.3),
        "accel_z": 9.81,
        # Vélocité cohérente avec la trajectoire circulaire
        # position = (200*cos(angle), 200*sin(angle)) → tangente = (-sin, cos) * speed
        # + composante de dérive latérale simulée
        "vel_x": speed * (-math.sin(t * 0.05) + drift_sim * math.cos(t * 0.05)),
        "vel_z": speed * ( math.cos(t * 0.05) + drift_sim * math.sin(t * 0.05)),
        # yaw = cap réel = direction tangente + offset dérive (cap ≠ direction de déplacement)
        "yaw": -(t * 0.05) + drift_sim,
        "ang_vel_y": 0.5 * math.sin(t * 0.3),              # yaw rate sim — pour ESP
        "norm_susp_fl": 0.5 + 0.3 * math.sin(t * 1.1),
        "norm_susp_fr": 0.5 + 0.3 * math.sin(t * 1.1 + 0.2),
        "norm_susp_rl": 0.5 + 0.3 * math.sin(t * 0.9),
        "norm_susp_rr": 0.5 + 0.3 * math.sin(t * 0.9 + 0.2),
        "tire_slip_ratio_fl": 0.03 * math.sin(t),
        "tire_slip_ratio_fr": 0.03 * math.sin(t),
        "tire_slip_ratio_rl": 0.12 * math.sin(t * 0.4),   # TC sim — patinage arrière cyclique
        "tire_slip_ratio_rr": 0.12 * math.sin(t * 0.4),
        "tire_combined_slip_fl": abs(0.1 * math.sin(t)),
        "tire_combined_slip_fr": abs(0.1 * math.sin(t)),
        "tire_combined_slip_rl": abs(0.15 * math.sin(t)),
        "tire_combined_slip_rr": abs(0.15 * math.sin(t)),
        "susp_travel_m_fl": 0.05 + 0.04 * math.sin(t * 1.1),
        "susp_travel_m_fr": 0.05 + 0.04 * math.sin(t * 1.1),
        "susp_travel_m_rl": 0.05 + 0.04 * math.sin(t * 0.9),
        "susp_travel_m_rr": 0.05 + 0.04 * math.sin(t * 0.9),
        "car_ordinal": 1270,   # 1982 DeLorean DMC 12 (présent dans car-names.json)
        "car_class": 4,
        "car_pi": 900,
        "drivetrain_type": 1,
        "num_cylinders": 6,
        "car_group": 1,
        # Impacts simulés : léger (~8 m/s) à t%60=15s, lourd (~35 m/s) à t%60=45s
        "smashable_vel_diff": max(0.0,
            8.0  * max(0.0, 1.0 - abs((t % 60.0) - 15.0) / 0.2),
            35.0 * max(0.0, 1.0 - abs((t % 60.0) - 45.0) / 0.2),
        ),
        "smashable_mass": 1200.0,
        "position_x": 200.0 * math.cos(t * 0.05),
        "position_z": 200.0 * math.sin(t * 0.05),
        "speed": max(0.0, speed),
        "power": 350000.0 * (throttle / 255),
        "torque": 450.0 * (throttle / 255),
        # FH6 transmet les temps pneus en °F (≈167–203 °F ≈ 75–95 °C après conversion)
        "tire_temp_fl": 167.0 + 36.0 * abs(math.sin(t * 0.3)),
        "tire_temp_fr": 167.0 + 36.0 * abs(math.sin(t * 0.3 + 0.1)),
        "tire_temp_rl": 172.4 + 36.0 * abs(math.sin(t * 0.3)),
        "tire_temp_rr": 172.4 + 36.0 * abs(math.sin(t * 0.3 + 0.1)),
        "boost": max(0.0, 8.0 * (throttle / 255)),
        "fuel": max(0.0, 1.0 - t / 3600.0),
        "dist_traveled": speed * t,
        "cur_lap_time": cur_lap,
        "best_lap_time": best_lap,
        "last_lap_time": last_lap,
        "cur_race_time": float(t),
        "lap_no": lap_no,
        "race_pos": 1,
        "accel":   throttle,
        "brake":   brake,
        "clutch":  max(0, min(255, int(200 * max(0.0, math.sin(t * 0.9) - 0.85)))),
        "handbrake": 255 if (t % 45) < 1.5 and speed < 20 else 0,  # frein à main ponctuel
        "gear":    gear,
        "steer":   max(-127, min(127, steer)),
        # ABS sim : correction proportionnelle au freinage
        "norm_ai_brake_diff": max(-127, min(127, int(40 * max(0.0, -math.sin(t * 0.4))))),
        # Slip angles cohérents avec drift_sim (arrière = drift, avant = ~0)
        "tire_slip_angle_fl":  drift_sim * 0.15,
        "tire_slip_angle_fr":  drift_sim * 0.15,
        "tire_slip_angle_rl":  drift_sim,          # arrière = angle de dérive complet
        "tire_slip_angle_rr":  drift_sim,
        # Surface sim : vibreurs à t%30=10s, flaques à t%30=20s
        "surface_rumble_fl": max(0.0, 0.8 - abs((t % 30) - 10) * 2),
        "surface_rumble_fr": max(0.0, 0.8 - abs((t % 30) - 10) * 2),
        "surface_rumble_rl": 0.05,
        "surface_rumble_rr": 0.05,
        "wheel_on_rumble_fl": max(0.0, 1.0 - abs((t % 30) - 10) * 3),
        "wheel_on_rumble_fr": max(0.0, 1.0 - abs((t % 30) - 10) * 3),
        "wheel_on_rumble_rl": 0.0,
        "wheel_on_rumble_rr": 0.0,
        "wheel_in_puddle_fl": max(0.0, 0.9 - abs((t % 30) - 20) * 4),
        "wheel_in_puddle_fr": max(0.0, 0.9 - abs((t % 30) - 20) * 4),
        "wheel_in_puddle_rl": max(0.0, 0.7 - abs((t % 30) - 20) * 4),
        "wheel_in_puddle_rr": max(0.0, 0.7 - abs((t % 30) - 20) * 4),
    })
    return PACKET_STRUCT.pack(*[v[f] for f in FIELDS])


def main():
    parser = argparse.ArgumentParser(description="Fake FH6 UDP telemetry transmitter")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5300)
    parser.add_argument("--hz", type=int, default=60)
    parser.add_argument("--duration", type=float, default=0.0,
                        help="If > 0, run for N seconds then send a burst of race-off packets to close the session.")
    args = parser.parse_args()

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    interval = 1.0 / args.hz
    start = time.time()
    sent = 0

    print(f"Transmitting fake FH6 telemetry to {args.host}:{args.port} @ {args.hz} Hz")
    print("Ctrl-C to stop.")
    def send_race_off_burst():
        """Force the recorder to close any ongoing session."""
        for i in range(90):  # > grace period
            t = time.time() - start
            data = make_packet(t, int(t * 1000))
            # Patch the first 4 bytes (is_race_on int32) to 0
            data = b"\x00\x00\x00\x00" + data[4:]
            sock.sendto(data, (args.host, args.port))
            time.sleep(interval)

    try:
        while True:
            t = time.time() - start
            data = make_packet(t, int(t * 1000))
            sock.sendto(data, (args.host, args.port))
            sent += 1
            if sent % (args.hz * 5) == 0:
                print(f"  t={t:.0f}s  pkt={sent}  size={len(data)}B")
            if args.duration > 0 and t >= args.duration:
                print(f"\nReached duration {args.duration}s, sending race-off burst…")
                send_race_off_burst()
                break
            time.sleep(interval)
    except KeyboardInterrupt:
        print(f"\nDone. Sent {sent} packets.")
    finally:
        sock.close()


if __name__ == "__main__":
    main()
