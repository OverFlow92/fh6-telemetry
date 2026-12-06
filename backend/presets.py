"""Presets de disposition du dashboard, stockés côté application.

Un preset = un nom + une liste de modules placés sur une grille de 12 colonnes
(position x/y, taille w/h). Ils sont enregistrés dans `data/presets.json` à côté de
l'application : tous les appareils connectés au même serveur (PC, tablette, téléphone)
voient donc les mêmes presets. Un preset s'exporte / s'importe sous forme de fichier JSON.
"""
import json
import os
import re
import threading
import time
import unicodedata
import uuid
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from .paths import app_data_root

COLS = 12
MAX_PRESETS = 200
MAX_ITEMS = 60
MAX_NAME = 60
EXPORT_FORMAT = "fh6-telemetry-preset"
EXPORT_VERSION = 1


def clean_name(name: str) -> str:
    """Nom lisible : sans caractères de contrôle, espaces normalisés, 1 à 60 caractères."""
    name = "".join(c for c in str(name) if unicodedata.category(c)[0] != "C" or c == " ")
    name = re.sub(r"\s+", " ", name).strip()
    if not name:
        raise ValueError("Le nom du preset ne peut pas être vide.")
    return name[:MAX_NAME]


class PresetItem(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{1,32}$")
    x: int = Field(ge=0, le=COLS - 1)
    y: int = Field(ge=0, le=199)
    w: int = Field(ge=1, le=COLS)
    h: int = Field(ge=1, le=20)

    @model_validator(mode="after")
    def _fits_in_grid(self):
        if self.x + self.w > COLS:
            raise ValueError(f"Le module dépasse de la grille ({COLS} colonnes).")
        return self


class PresetIn(BaseModel):
    name: str
    items: list[PresetItem] = Field(default_factory=list, max_length=MAX_ITEMS)

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return clean_name(v)


class PresetPatch(BaseModel):
    name: str | None = None
    items: list[PresetItem] | None = Field(default=None, max_length=MAX_ITEMS)

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return None if v is None else clean_name(v)


class PresetImport(BaseModel):
    format: Literal["fh6-telemetry-preset"]
    version: int = Field(ge=1, le=EXPORT_VERSION)
    name: str
    items: list[PresetItem] = Field(default_factory=list, max_length=MAX_ITEMS)

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return clean_name(v)


class PresetNotFound(KeyError):
    pass


class TooManyPresets(ValueError):
    pass


def _now_ms() -> int:
    return int(time.time() * 1000)


def _items(items) -> list[dict]:
    return [i.model_dump() if hasattr(i, "model_dump") else dict(i) for i in items]


class PresetStore:
    def __init__(self, path: Path | None = None) -> None:
        self._path = path
        self._lock = threading.RLock()

    @property
    def path(self) -> Path:
        return self._path or (app_data_root() / "data" / "presets.json")

    # ── Lecture / écriture du fichier ───────────────────────────────────
    def _read(self) -> list[dict]:
        p = self.path
        if not p.exists():
            return []
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            presets = data["presets"]
            if not isinstance(presets, list):
                raise ValueError("presets n'est pas une liste")
            return presets
        except Exception:
            # Fichier abîmé : on le met de côté (jamais écrasé) et on repart d'une liste vide.
            try:
                p.replace(p.with_name(f"presets.corrupt-{_now_ms()}.json"))
            except OSError:
                pass
            return []

    def _write(self, presets: list[dict]) -> None:
        p = self.path
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(p.name + ".tmp")
        tmp.write_text(json.dumps({"presets": presets}, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, p)

    @staticmethod
    def _unique_name(name: str, presets: list[dict], ignore_id: str | None = None) -> str:
        taken = {p["name"].casefold() for p in presets if p["id"] != ignore_id}
        if name.casefold() not in taken:
            return name
        n = 2
        while True:
            suffix = f" ({n})"
            candidate = name[: MAX_NAME - len(suffix)] + suffix
            if candidate.casefold() not in taken:
                return candidate
            n += 1

    # ── API ─────────────────────────────────────────────────────────────
    def all(self) -> list[dict]:
        with self._lock:
            return self._read()

    def get(self, preset_id: str) -> dict:
        with self._lock:
            for p in self._read():
                if p["id"] == preset_id:
                    return p
        raise PresetNotFound(preset_id)

    def create(self, name: str, items) -> dict:
        with self._lock:
            presets = self._read()
            if len(presets) >= MAX_PRESETS:
                raise TooManyPresets(f"Limite de {MAX_PRESETS} presets atteinte.")
            now = _now_ms()
            preset = {
                "id": uuid.uuid4().hex[:12],
                "name": self._unique_name(clean_name(name), presets),
                "items": _items(items),
                "created": now,
                "updated": now,
            }
            presets.append(preset)
            self._write(presets)
            return preset

    def update(self, preset_id: str, name: str | None = None, items=None) -> dict:
        with self._lock:
            presets = self._read()
            for p in presets:
                if p["id"] == preset_id:
                    if name is not None:
                        p["name"] = self._unique_name(clean_name(name), presets, ignore_id=preset_id)
                    if items is not None:
                        p["items"] = _items(items)
                    p["updated"] = _now_ms()
                    self._write(presets)
                    return p
        raise PresetNotFound(preset_id)

    def delete(self, preset_id: str) -> None:
        with self._lock:
            presets = self._read()
            kept = [p for p in presets if p["id"] != preset_id]
            if len(kept) == len(presets):
                raise PresetNotFound(preset_id)
            self._write(kept)

    @staticmethod
    def export_payload(preset: dict) -> dict:
        return {
            "format": EXPORT_FORMAT,
            "version": EXPORT_VERSION,
            "name": preset["name"],
            "items": preset["items"],
        }


store = PresetStore()
