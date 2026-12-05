"""
FH6 UDP 'Car Dash' packet — decoded structure: 323 bytes, little-endian
(packets of 324 bytes or more are accepted; trailing bytes are ignored).

Layout:
  Sled  (0–231):  core vehicle physics (identical to FH5)
  FH6   (232–243): CarGroup, SmashableVelDiff, SmashableMass
  Dash  (244–322): position, inputs, lap timing

We use struct.unpack_from so packets over 323 bytes are fine.
Confirmed offsets from community tools:
  speed @ 256, throttle @ 315, brake @ 316, gear @ 319
"""
import struct
from dataclasses import dataclass, field

# fmt: off
_FMT = (
    "<"
    "i"      # 0   is_race_on
    "I"      # 4   timestamp_ms
    "fff"    # 8   engine_max_rpm, engine_idle_rpm, current_engine_rpm
    "fff"    # 20  accel_x, accel_y, accel_z  (m/s²)
    "fff"    # 32  vel_x, vel_y, vel_z  (m/s)
    "fff"    # 44  ang_vel_x, ang_vel_y, ang_vel_z  (rad/s)
    "fff"    # 56  yaw, pitch, roll  (rad)
    "ffff"   # 68  norm_susp_fl, fr, rl, rr
    "ffff"   # 84  tire_slip_ratio_fl, fr, rl, rr
    "ffff"   # 100 wheel_rot_speed_fl, fr, rl, rr  (rad/s)
    "ffff"   # 116 wheel_on_rumble_fl, fr, rl, rr
    "ffff"   # 132 wheel_in_puddle_fl, fr, rl, rr
    "ffff"   # 148 surface_rumble_fl, fr, rl, rr
    "ffff"   # 164 tire_slip_angle_fl, fr, rl, rr
    "ffff"   # 180 tire_combined_slip_fl, fr, rl, rr
    "ffff"   # 196 susp_travel_m_fl, fr, rl, rr
    "iiiii"  # 212 car_ordinal, car_class, car_pi, drivetrain_type, num_cylinders
    "i"      # 232 car_group  (FH6)
    "ff"     # 236 smashable_vel_diff, smashable_mass  (FH6)
    "fff"    # 244 position_x, position_y, position_z
    "f"      # 256 speed  (m/s)
    "f"      # 260 power  (W)
    "f"      # 264 torque  (N·m)
    "ffff"   # 268 tire_temp_fl, fr, rl, rr  (°F bruts — convertis en °C dans to_dashboard_dict)
    "f"      # 284 boost  (psi)
    "f"      # 288 fuel  (0–1)
    "f"      # 292 dist_traveled
    "ffff"   # 296 best_lap_time, last_lap_time, cur_lap_time, cur_race_time  (s)
    "H"      # 312 lap_no
    "B"      # 314 race_pos
    "B"      # 315 accel  (0–255)
    "B"      # 316 brake
    "B"      # 317 clutch
    "B"      # 318 handbrake
    "B"      # 319 gear
    "b"      # 320 steer  (-127–127)
    "b"      # 321 norm_driving_line
    "b"      # 322 norm_ai_brake_diff
)
# fmt: on

PACKET_STRUCT = struct.Struct(_FMT)
PACKET_MIN_SIZE = PACKET_STRUCT.size  # 323


def _f2c(f: float) -> float:
    """FH6 envoie les températures pneus en Fahrenheit ; on les expose en °C."""
    return round((f - 32.0) / 1.8, 1)

FIELDS = (
    "is_race_on", "timestamp_ms",
    "engine_max_rpm", "engine_idle_rpm", "current_engine_rpm",
    "accel_x", "accel_y", "accel_z",
    "vel_x", "vel_y", "vel_z",
    "ang_vel_x", "ang_vel_y", "ang_vel_z",
    "yaw", "pitch", "roll",
    "norm_susp_fl", "norm_susp_fr", "norm_susp_rl", "norm_susp_rr",
    "tire_slip_ratio_fl", "tire_slip_ratio_fr", "tire_slip_ratio_rl", "tire_slip_ratio_rr",
    "wheel_rot_speed_fl", "wheel_rot_speed_fr", "wheel_rot_speed_rl", "wheel_rot_speed_rr",
    "wheel_on_rumble_fl", "wheel_on_rumble_fr", "wheel_on_rumble_rl", "wheel_on_rumble_rr",
    "wheel_in_puddle_fl", "wheel_in_puddle_fr", "wheel_in_puddle_rl", "wheel_in_puddle_rr",
    "surface_rumble_fl", "surface_rumble_fr", "surface_rumble_rl", "surface_rumble_rr",
    "tire_slip_angle_fl", "tire_slip_angle_fr", "tire_slip_angle_rl", "tire_slip_angle_rr",
    "tire_combined_slip_fl", "tire_combined_slip_fr", "tire_combined_slip_rl", "tire_combined_slip_rr",
    "susp_travel_m_fl", "susp_travel_m_fr", "susp_travel_m_rl", "susp_travel_m_rr",
    "car_ordinal", "car_class", "car_pi", "drivetrain_type", "num_cylinders",
    "car_group",
    "smashable_vel_diff", "smashable_mass",
    "position_x", "position_y", "position_z",
    "speed", "power", "torque",
    "tire_temp_fl", "tire_temp_fr", "tire_temp_rl", "tire_temp_rr",
    "boost", "fuel", "dist_traveled",
    "best_lap_time", "last_lap_time", "cur_lap_time", "cur_race_time",
    "lap_no", "race_pos",
    "accel", "brake", "clutch", "handbrake", "gear", "steer",
    "norm_driving_line", "norm_ai_brake_diff",
)


@dataclass
class Packet:
    is_race_on: int
    timestamp_ms: int
    engine_max_rpm: float
    engine_idle_rpm: float
    current_engine_rpm: float
    accel_x: float; accel_y: float; accel_z: float
    vel_x: float; vel_y: float; vel_z: float
    ang_vel_x: float; ang_vel_y: float; ang_vel_z: float
    yaw: float; pitch: float; roll: float
    norm_susp_fl: float; norm_susp_fr: float; norm_susp_rl: float; norm_susp_rr: float
    tire_slip_ratio_fl: float; tire_slip_ratio_fr: float; tire_slip_ratio_rl: float; tire_slip_ratio_rr: float
    wheel_rot_speed_fl: float; wheel_rot_speed_fr: float; wheel_rot_speed_rl: float; wheel_rot_speed_rr: float
    wheel_on_rumble_fl: float; wheel_on_rumble_fr: float; wheel_on_rumble_rl: float; wheel_on_rumble_rr: float
    wheel_in_puddle_fl: float; wheel_in_puddle_fr: float; wheel_in_puddle_rl: float; wheel_in_puddle_rr: float
    surface_rumble_fl: float; surface_rumble_fr: float; surface_rumble_rl: float; surface_rumble_rr: float
    tire_slip_angle_fl: float; tire_slip_angle_fr: float; tire_slip_angle_rl: float; tire_slip_angle_rr: float
    tire_combined_slip_fl: float; tire_combined_slip_fr: float; tire_combined_slip_rl: float; tire_combined_slip_rr: float
    susp_travel_m_fl: float; susp_travel_m_fr: float; susp_travel_m_rl: float; susp_travel_m_rr: float
    car_ordinal: int; car_class: int; car_pi: int; drivetrain_type: int; num_cylinders: int
    car_group: int
    smashable_vel_diff: float; smashable_mass: float
    position_x: float; position_y: float; position_z: float
    speed: float
    power: float
    torque: float
    tire_temp_fl: float; tire_temp_fr: float; tire_temp_rl: float; tire_temp_rr: float
    boost: float
    fuel: float
    dist_traveled: float
    best_lap_time: float; last_lap_time: float; cur_lap_time: float; cur_race_time: float
    lap_no: int
    race_pos: int
    accel: int; brake: int; clutch: int; handbrake: int; gear: int
    steer: int
    norm_driving_line: int
    norm_ai_brake_diff: int

    def speed_kmh(self) -> float:
        return self.speed * 3.6

    def rpm_pct(self) -> float:
        span = self.engine_max_rpm - self.engine_idle_rpm
        if span <= 0:
            return 0.0
        return max(0.0, min(1.0, (self.current_engine_rpm - self.engine_idle_rpm) / span))

    def to_dict(self) -> dict:
        return {f: getattr(self, f) for f in FIELDS}

    def to_dashboard_dict(self) -> dict:
        """Lightweight payload for WebSocket — only the fields the UI needs."""
        return {
            "ts": self.timestamp_ms,
            "race": self.is_race_on,
            "speed_kmh": round(self.speed_kmh(), 1),
            "rpm": round(self.current_engine_rpm),
            "rpm_max": round(self.engine_max_rpm),
            "gear": self.gear,
            "throttle": self.accel,
            "brake": self.brake,
            "clutch": self.clutch,
            "steer": self.steer,
            "boost": round(self.boost, 2),
            "fuel": round(self.fuel, 3),
            "g_lat": round(self.accel_x / 9.81, 3),
            "g_lon": round(self.accel_y / 9.81, 3),
            "susp": [round(self.norm_susp_fl, 3), round(self.norm_susp_fr, 3),
                     round(self.norm_susp_rl, 3), round(self.norm_susp_rr, 3)],
            "tire_temp": [_f2c(self.tire_temp_fl), _f2c(self.tire_temp_fr),
                          _f2c(self.tire_temp_rl), _f2c(self.tire_temp_rr)],
            "tire_slip": [round(self.tire_combined_slip_fl, 3), round(self.tire_combined_slip_fr, 3),
                          round(self.tire_combined_slip_rl, 3), round(self.tire_combined_slip_rr, 3)],
            "smash_vel": round(abs(self.smashable_vel_diff), 2),
            "power_cv": round(self.power / 735.5),
            "torque": round(self.torque, 1),
            "slip_ratio": [round(self.tire_slip_ratio_fl, 3), round(self.tire_slip_ratio_fr, 3),
                           round(self.tire_slip_ratio_rl, 3), round(self.tire_slip_ratio_rr, 3)],
            "ang_vel_y":      round(self.ang_vel_y, 3),
            "ai_brake":       self.norm_ai_brake_diff,
            # ── Nouveaux champs ──────────────────────────────────────
            "handbrake":      self.handbrake,
            "vel":            [round(self.vel_x, 2), round(self.vel_z, 2)],
            "yaw":            round(self.yaw, 4),
            "slip_angle":     [round(self.tire_slip_angle_fl, 4), round(self.tire_slip_angle_fr, 4),
                               round(self.tire_slip_angle_rl, 4), round(self.tire_slip_angle_rr, 4)],
            "surface_rumble": [round(self.surface_rumble_fl, 3), round(self.surface_rumble_fr, 3),
                               round(self.surface_rumble_rl, 3), round(self.surface_rumble_rr, 3)],
            "on_rumble":      [round(self.wheel_on_rumble_fl, 2), round(self.wheel_on_rumble_fr, 2),
                               round(self.wheel_on_rumble_rl, 2), round(self.wheel_on_rumble_rr, 2)],
            "in_puddle":      [round(self.wheel_in_puddle_fl, 2), round(self.wheel_in_puddle_fr, 2),
                               round(self.wheel_in_puddle_rl, 2), round(self.wheel_in_puddle_rr, 2)],
            "dist":           round(self.dist_traveled, 1),
            # ────────────────────────────────────────────────────────
            "pos": [round(self.position_x, 2), round(self.position_y, 2), round(self.position_z, 2)],
            "lap": self.lap_no,
            "lap_cur": round(self.cur_lap_time, 3),
            "lap_best": round(self.best_lap_time, 3),
            "lap_last": round(self.last_lap_time, 3),
            "race_time": round(self.cur_race_time, 3),
            "race_pos": self.race_pos,
            "car_ordinal": self.car_ordinal,
            "car_class":   self.car_class,
            "car_pi":      self.car_pi,
            "drivetrain":  self.drivetrain_type,   # 0=FWD  1=RWD  2=AWD
            "cylinders":   self.num_cylinders,
        }
