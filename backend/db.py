"""SQLite layer. One DB file in data/fh6.db.

Schema:
  sessions  — one row per recorded session (race-on → race-off)
  telemetry — raw UDP payloads keyed by (session_id, t_ms)
  laps      — detected laps with their times
"""
import sqlite3
from pathlib import Path
from typing import Iterable

from . import config
from .paths import app_data_root

_SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  car_ordinal INTEGER,
  car_class INTEGER,
  car_pi INTEGER,
  packet_count INTEGER DEFAULT 0,
  duration_ms INTEGER DEFAULT 0,
  best_lap_ms INTEGER,
  label TEXT,
  bookmarked INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS telemetry (
  session_id INTEGER NOT NULL,
  t_ms INTEGER NOT NULL,
  payload BLOB NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tel_session_t ON telemetry(session_id, t_ms);

CREATE TABLE IF NOT EXISTS laps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  lap_number INTEGER,
  lap_time_ms INTEGER,
  start_t_ms INTEGER,
  end_t_ms INTEGER,
  is_best INTEGER DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_laps_session ON laps(session_id);
"""

def _resolve_db_path() -> Path:
    p = Path(config.DB_PATH)
    return p if p.is_absolute() else app_data_root() / p


def connect() -> sqlite3.Connection:
    """New connection. SQLite is thread-safe per-connection with WAL."""
    db_path = _resolve_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), isolation_level=None, check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA foreign_keys=ON")
    conn.row_factory = sqlite3.Row
    return conn


def init() -> None:
    conn = connect()
    try:
        conn.executescript(_SCHEMA)
    finally:
        conn.close()


# ───────────────────── Session CRUD ────────────────────

def create_session(started_at: int, car_ordinal: int, car_class: int, car_pi: int) -> int:
    conn = connect()
    try:
        cur = conn.execute(
            "INSERT INTO sessions (started_at, car_ordinal, car_class, car_pi) "
            "VALUES (?, ?, ?, ?)",
            (started_at, car_ordinal, car_class, car_pi),
        )
        return cur.lastrowid
    finally:
        conn.close()


def end_session(session_id: int, ended_at: int, packet_count: int, duration_ms: int, best_lap_ms: int | None) -> None:
    conn = connect()
    try:
        conn.execute(
            "UPDATE sessions SET ended_at=?, packet_count=?, duration_ms=?, best_lap_ms=? WHERE id=?",
            (ended_at, packet_count, duration_ms, best_lap_ms, session_id),
        )
    finally:
        conn.close()


def list_sessions(limit: int = 200) -> list[dict]:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT s.*, (SELECT COUNT(*) FROM laps WHERE session_id=s.id) AS lap_count "
            "FROM sessions s ORDER BY started_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_session(session_id: int) -> dict | None:
    conn = connect()
    try:
        row = conn.execute("SELECT * FROM sessions WHERE id=?", (session_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def update_session(session_id: int, *, label: str | None = None, bookmarked: int | None = None) -> bool:
    fields, params = [], []
    if label is not None:
        fields.append("label=?"); params.append(label)
    if bookmarked is not None:
        fields.append("bookmarked=?"); params.append(int(bool(bookmarked)))
    if not fields:
        return False
    params.append(session_id)
    conn = connect()
    try:
        cur = conn.execute(f"UPDATE sessions SET {', '.join(fields)} WHERE id=?", params)
        return cur.rowcount > 0
    finally:
        conn.close()


def delete_session(session_id: int) -> bool:
    conn = connect()
    try:
        cur = conn.execute("DELETE FROM sessions WHERE id=?", (session_id,))
        return cur.rowcount > 0
    finally:
        conn.close()


# ───────────────────── Telemetry I/O ────────────────────

def insert_telemetry_batch(session_id: int, rows: Iterable[tuple[int, bytes]]) -> None:
    """rows = iterable of (t_ms, payload_bytes)"""
    conn = connect()
    try:
        conn.execute("BEGIN")
        conn.executemany(
            "INSERT INTO telemetry (session_id, t_ms, payload) VALUES (?, ?, ?)",
            [(session_id, t, p) for t, p in rows],
        )
        conn.execute("COMMIT")
    finally:
        conn.close()


def fetch_telemetry(session_id: int, *, start_t_ms: int = 0, end_t_ms: int | None = None,
                    limit: int = 5000) -> list[dict]:
    """Returns rows {t_ms, payload (bytes)} ordered by t_ms ASC."""
    conn = connect()
    try:
        if end_t_ms is None:
            rows = conn.execute(
                "SELECT t_ms, payload FROM telemetry WHERE session_id=? AND t_ms>=? "
                "ORDER BY t_ms ASC LIMIT ?",
                (session_id, start_t_ms, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT t_ms, payload FROM telemetry WHERE session_id=? AND t_ms BETWEEN ? AND ? "
                "ORDER BY t_ms ASC LIMIT ?",
                (session_id, start_t_ms, end_t_ms, limit),
            ).fetchall()
        return [{"t_ms": r["t_ms"], "payload": r["payload"]} for r in rows]
    finally:
        conn.close()


def session_time_bounds(session_id: int) -> tuple[int, int] | None:
    """Return (min_t_ms, max_t_ms) of stored telemetry for the session."""
    conn = connect()
    try:
        row = conn.execute(
            "SELECT MIN(t_ms) AS lo, MAX(t_ms) AS hi FROM telemetry WHERE session_id=?",
            (session_id,),
        ).fetchone()
        if not row or row["lo"] is None:
            return None
        return row["lo"], row["hi"]
    finally:
        conn.close()


# ───────────────────── Laps ────────────────────

def insert_lap(session_id: int, lap_number: int, lap_time_ms: int,
               start_t_ms: int, end_t_ms: int) -> int:
    conn = connect()
    try:
        cur = conn.execute(
            "INSERT INTO laps (session_id, lap_number, lap_time_ms, start_t_ms, end_t_ms) "
            "VALUES (?, ?, ?, ?, ?)",
            (session_id, lap_number, lap_time_ms, start_t_ms, end_t_ms),
        )
        return cur.lastrowid
    finally:
        conn.close()


def list_laps(session_id: int) -> list[dict]:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT * FROM laps WHERE session_id=? ORDER BY lap_number ASC",
            (session_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def mark_best_lap(session_id: int) -> int | None:
    """Find the fastest lap > 0 and mark it. Returns lap_time_ms of best."""
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, lap_time_ms FROM laps WHERE session_id=? AND lap_time_ms>0 "
            "ORDER BY lap_time_ms ASC LIMIT 1",
            (session_id,),
        ).fetchone()
        if not row:
            return None
        conn.execute("UPDATE laps SET is_best=0 WHERE session_id=?", (session_id,))
        conn.execute("UPDATE laps SET is_best=1 WHERE id=?", (row["id"],))
        return row["lap_time_ms"]
    finally:
        conn.close()
