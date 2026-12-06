import csv
import io
import json
import re
import unicodedata

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel

from . import db
from .buffer import buffer
from .packet_parser import parse
from .presets import (
    PresetImport, PresetIn, PresetNotFound, PresetPatch, TooManyPresets, store as preset_store,
)
from .session_recorder import recorder

router = APIRouter(prefix="/api")


# ───────────────────── Live status / snapshot ────────────────────

@router.get("/status")
def status():
    pkt = buffer.latest()
    base = {
        "connected": buffer.is_fresh(),
        "buffer_len": len(buffer),
        "recording": recorder.session_id is not None,
        "current_session_id": recorder.session_id,
        "demo": buffer.is_demo(),
    }
    if pkt is None:
        return base
    return {
        **base,
        "is_race_on": pkt.is_race_on,
        "speed_kmh": round(pkt.speed_kmh(), 1),
        "rpm": round(pkt.current_engine_rpm),
        "gear": pkt.gear,
    }


@router.get("/snapshot")
def snapshot():
    pkt = buffer.latest()
    return pkt.to_dict() if pkt else {}


# ───────────────────── Sessions ────────────────────

class SessionPatch(BaseModel):
    label: str | None = None
    bookmarked: bool | None = None


@router.get("/sessions")
def list_sessions(limit: int = 200):
    return {"sessions": db.list_sessions(limit=limit)}


@router.get("/sessions/{session_id}")
def get_session(session_id: int):
    s = db.get_session(session_id)
    if not s:
        raise HTTPException(404, "session not found")
    s["laps"] = db.list_laps(session_id)
    s["time_bounds"] = db.session_time_bounds(session_id)
    return s


@router.patch("/sessions/{session_id}")
def patch_session(session_id: int, body: SessionPatch):
    if not db.get_session(session_id):
        raise HTTPException(404, "session not found")
    db.update_session(session_id, label=body.label,
                      bookmarked=(1 if body.bookmarked else 0) if body.bookmarked is not None else None)
    return db.get_session(session_id)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: int):
    if recorder.session_id == session_id:
        raise HTTPException(409, "cannot delete the session currently being recorded")
    if not db.delete_session(session_id):
        raise HTTPException(404, "session not found")
    return {"deleted": session_id}


# ───────────────────── CSV Export ────────────────────

_CSV_HEADERS = [
    "t_ms", "speed_kmh", "rpm", "gear", "throttle", "brake", "clutch", "steer", "handbrake",
    "boost", "fuel", "g_lat", "g_lon",
    "pos_x", "pos_y", "pos_z",
    "lap", "lap_cur",
    "tire_temp_fl", "tire_temp_fr", "tire_temp_rl", "tire_temp_rr",
    "susp_fl", "susp_fr", "susp_rl", "susp_rr",
    "slip_ratio_fl", "slip_ratio_fr", "slip_ratio_rl", "slip_ratio_rr",
    "slip_angle_fl", "slip_angle_fr", "slip_angle_rl", "slip_angle_rr",
    "power_cv", "torque", "dist",
]


@router.get("/sessions/{session_id}/export")
def export_session_csv(session_id: int):
    """Stream all telemetry for a session as CSV — suitable for external analysis tools."""
    if not db.get_session(session_id):
        raise HTTPException(404, "session not found")

    rows = db.fetch_telemetry(session_id, limit=360000)

    def _generate():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(_CSV_HEADERS)
        yield buf.getvalue()

        for r in rows:
            pkt = parse(r["payload"])
            if pkt is None:
                continue
            d = pkt.to_dashboard_dict()
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow([
                r["t_ms"],
                d["speed_kmh"], d["rpm"], d["gear"],
                d["throttle"], d["brake"], d["clutch"], d["steer"], d["handbrake"],
                d["boost"], d["fuel"], d["g_lat"], d["g_lon"],
                *d["pos"],
                d["lap"], d["lap_cur"],
                *d["tire_temp"],
                *d["susp"],
                *d["slip_ratio"],
                *d["slip_angle"],
                d["power_cv"], d["torque"], d.get("dist", 0),
            ])
            yield buf.getvalue()

    filename = f"session_{session_id}.csv"
    return StreamingResponse(
        _generate(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ───────────────────── Playback ────────────────────

@router.get("/sessions/{session_id}/packets")
def get_packets(session_id: int, start_t_ms: int = 0, end_t_ms: int | None = None,
                limit: int = 3600):
    """Return parsed packets as JSON (dashboard-shaped) for replay."""
    if not db.get_session(session_id):
        raise HTTPException(404, "session not found")
    rows = db.fetch_telemetry(session_id, start_t_ms=start_t_ms, end_t_ms=end_t_ms, limit=limit)
    out = []
    for r in rows:
        pkt = parse(r["payload"])
        if pkt is None:
            continue
        d = pkt.to_dashboard_dict()
        d["t_ms"] = r["t_ms"]
        out.append(d)
    return {"session_id": session_id, "count": len(out), "packets": out}


# ───────────────────── Presets de disposition (partagés entre appareils) ────────────────────

def _slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-zA-Z0-9]+", "-", ascii_name).strip("-").lower()[:40] or "preset"


@router.get("/presets")
def list_presets():
    return {"presets": preset_store.all()}


@router.post("/presets", status_code=201)
def create_preset(body: PresetIn):
    try:
        return preset_store.create(body.name, body.items)
    except TooManyPresets as e:
        raise HTTPException(409, str(e))


# Import d'un fichier exporté (déclaré AVANT /presets/{preset_id} pour ne pas être pris pour un id)
@router.post("/presets/import", status_code=201)
def import_preset(body: PresetImport):
    try:
        return preset_store.create(body.name, body.items)
    except TooManyPresets as e:
        raise HTTPException(409, str(e))


@router.put("/presets/{preset_id}")
def update_preset(preset_id: str, body: PresetPatch):
    try:
        return preset_store.update(preset_id, name=body.name, items=body.items)
    except PresetNotFound:
        raise HTTPException(404, "preset not found")


@router.delete("/presets/{preset_id}", status_code=204)
def delete_preset(preset_id: str):
    try:
        preset_store.delete(preset_id)
    except PresetNotFound:
        raise HTTPException(404, "preset not found")
    return Response(status_code=204)


@router.get("/presets/{preset_id}/export")
def export_preset(preset_id: str):
    try:
        preset = preset_store.get(preset_id)
    except PresetNotFound:
        raise HTTPException(404, "preset not found")
    payload = json.dumps(preset_store.export_payload(preset), ensure_ascii=False, indent=1)
    return Response(
        payload,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{_slug(preset["name"])}.fh6preset.json"'},
    )
