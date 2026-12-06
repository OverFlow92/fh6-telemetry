"""Presets de disposition : stockage, validation stricte, API, export/import."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from pydantic import ValidationError

from backend.presets import (
    MAX_ITEMS, MAX_PRESETS, PresetIn, PresetItem, PresetNotFound, PresetStore, TooManyPresets,
)

ITEMS = [
    {"id": "speedometer", "x": 0, "y": 0, "w": 4, "h": 4},
    {"id": "gear", "x": 4, "y": 0, "w": 2, "h": 4},
]


@pytest.fixture
def store(tmp_path):
    return PresetStore(tmp_path / "data" / "presets.json")


def test_create_list_update_delete(store):
    assert store.all() == []
    p = store.create("Tablette 1 vertical", [PresetItem(**i) for i in ITEMS])
    assert p["name"] == "Tablette 1 vertical" and len(p["id"]) == 12 and p["items"] == ITEMS
    assert [x["id"] for x in store.all()] == [p["id"]]
    renamed = store.update(p["id"], name="PC horizontal")
    assert renamed["name"] == "PC horizontal" and renamed["items"] == ITEMS
    moved = store.update(p["id"], items=[PresetItem(id="gear", x=8, y=2, w=2, h=2)])
    assert moved["items"] == [{"id": "gear", "x": 8, "y": 2, "w": 2, "h": 2}]
    assert moved["updated"] >= p["updated"]
    store.delete(p["id"])
    assert store.all() == []
    with pytest.raises(PresetNotFound):
        store.get(p["id"])
    with pytest.raises(PresetNotFound):
        store.delete(p["id"])


def test_names_are_unique_and_cleaned(store):
    a = store.create("  Mon   preset \n", [])
    b = store.create("mon preset", [])
    c = store.create("Mon preset", [])
    assert a["name"] == "Mon preset"
    assert b["name"] == "mon preset (2)" and c["name"] == "Mon preset (3)"
    assert store.update(b["id"], name="Mon preset")["name"] == "Mon preset (2)"   # son ancien nom est libre
    with pytest.raises(ValueError):
        store.create("   ", [])


def test_data_survives_a_new_store_instance(store, tmp_path):
    p = store.create("Persistant", [PresetItem(**i) for i in ITEMS])
    again = PresetStore(tmp_path / "data" / "presets.json")
    assert again.get(p["id"])["items"] == ITEMS


def test_corrupt_file_is_kept_aside_not_overwritten(tmp_path):
    path = tmp_path / "presets.json"
    path.write_text("{ pas du json", encoding="utf-8")
    s = PresetStore(path)
    assert s.all() == []
    assert list(tmp_path.glob("presets.corrupt-*.json")), "le fichier abîmé doit être conservé"
    s.create("Nouveau", [])
    assert len(s.all()) == 1


def test_limit_of_presets(store):
    for i in range(MAX_PRESETS):
        store.create(f"p{i}", [])
    with pytest.raises(TooManyPresets):
        store.create("de trop", [])


@pytest.mark.parametrize("bad", [
    {"id": "gear", "x": 11, "y": 0, "w": 2, "h": 2},       # dépasse de la grille
    {"id": "gear", "x": -1, "y": 0, "w": 2, "h": 2},
    {"id": "gear", "x": 0, "y": 0, "w": 0, "h": 2},
    {"id": "gear", "x": 0, "y": 0, "w": 2, "h": 21},
    {"id": "Gear!", "x": 0, "y": 0, "w": 2, "h": 2},       # identifiant invalide
    {"id": "<script>", "x": 0, "y": 0, "w": 2, "h": 2},
    {"id": "gear", "x": "a", "y": 0, "w": 2, "h": 2},
])
def test_invalid_items_are_rejected(bad):
    with pytest.raises(ValidationError):
        PresetItem(**bad)


def test_too_many_items_rejected():
    items = [{"id": "gear", "x": 0, "y": i, "w": 1, "h": 1} for i in range(MAX_ITEMS + 1)]
    with pytest.raises(ValidationError):
        PresetIn(name="x", items=items)


# ───────── API ─────────
@pytest.fixture
def client(tmp_path):
    pytest.importorskip("httpx")
    from fastapi.testclient import TestClient
    from backend.main import app
    from backend.presets import store as global_store
    old = global_store._path
    global_store._path = tmp_path / "presets.json"
    try:
        yield TestClient(app)   # sans « with » : pas de lifespan (ni port UDP ouvert)
    finally:
        global_store._path = old


def test_api_full_cycle_and_sharing_between_devices(client):
    assert client.get("/api/presets").json() == {"presets": []}
    r = client.post("/api/presets", json={"name": "Téléphone vertical", "items": ITEMS})
    assert r.status_code == 201
    pid = r.json()["id"]
    # un autre appareil (autre client HTTP) voit le même preset
    assert [p["name"] for p in client.get("/api/presets").json()["presets"]] == ["Téléphone vertical"]
    r = client.put(f"/api/presets/{pid}", json={"name": "Téléphone horizontal"})
    assert r.status_code == 200 and r.json()["name"] == "Téléphone horizontal"
    assert client.delete(f"/api/presets/{pid}").status_code == 204
    assert client.delete(f"/api/presets/{pid}").status_code == 404
    assert client.put(f"/api/presets/{pid}", json={"name": "x"}).status_code == 404


def test_api_rejects_bad_payloads(client):
    bad_item = {"id": "gear", "x": 11, "y": 0, "w": 2, "h": 2}
    assert client.post("/api/presets", json={"name": "x", "items": [bad_item]}).status_code == 422
    assert client.post("/api/presets", json={"name": "   ", "items": []}).status_code == 422
    assert client.post("/api/presets", json={"items": []}).status_code == 422


def test_export_then_import_roundtrip(client):
    pid = client.post("/api/presets", json={"name": "Écran PC", "items": ITEMS}).json()["id"]
    r = client.get(f"/api/presets/{pid}/export")
    assert r.status_code == 200
    assert "ecran-pc.fh6preset.json" in r.headers["content-disposition"]
    exported = r.json()
    assert exported["format"] == "fh6-telemetry-preset" and exported["version"] == 1
    assert exported["name"] == "Écran PC" and exported["items"] == ITEMS
    # un autre joueur importe le fichier : nouveau preset, nom dédoublonné
    r = client.post("/api/presets/import", content=json.dumps(exported), headers={"content-type": "application/json"})
    assert r.status_code == 201
    imported = r.json()
    assert imported["id"] != pid and imported["items"] == ITEMS and imported["name"] == "Écran PC (2)"


def test_import_rejects_foreign_or_broken_files(client):
    assert client.post("/api/presets/import", json={"name": "x", "items": []}).status_code == 422
    assert client.post("/api/presets/import", json={"format": "autre", "version": 1, "name": "x", "items": []}).status_code == 422
    assert client.post("/api/presets/import", json={"format": "fh6-telemetry-preset", "version": 99, "name": "x", "items": []}).status_code == 422
    assert client.get("/api/presets/inconnu/export").status_code == 404
