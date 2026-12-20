from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SessionLocal, configure_engine, init_db
from app.main import app
from app.seed import seed_gages, seed_users_if_empty

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def _client(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir()
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    get_settings.cache_clear()
    settings = get_settings()
    monkeypatch.setattr(settings, "upload_dir", upload_dir)
    photo_dir = tmp_path / "photos"
    photo_dir.mkdir()
    monkeypatch.setattr(settings, "photo_dir", photo_dir)
    configure_engine(settings.database_url)
    init_db()
    db = SessionLocal()
    try:
        seed_gages(db, replace=True)
        seed_users_if_empty(db)
    finally:
        db.close()
    return TestClient(app)


def _login(client: TestClient, username: str, password: str) -> str:
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def _process_sample(client: TestClient, headers: dict[str, str]) -> dict:
    with (SAMPLES / "bracket_rev_c.png").open("rb") as handle:
        uploaded = client.post(
            "/api/drawings/upload",
            files={"file": ("bracket_rev_c.png", handle, "image/png")},
            headers=headers,
        )
    assert uploaded.status_code == 200, uploaded.text
    drawing_id = uploaded.json()["id"]
    processed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert processed.status_code == 200, processed.text
    return processed.json()


def test_health_includes_shop_counts(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert "drawing_count" in body
    assert "cal_overdue_count" in body


def test_floor_inspection_is_public_and_stores_result(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_sample(client, headers)
    drawing_id = plan["drawing"]["id"]
    part_number = plan["drawing"]["part_number"]

    plans = client.get("/api/floor/plans")
    assert plans.status_code == 200
    assert any(item["drawing_id"] == drawing_id for item in plans.json())

    submitted = client.post(
        "/api/floor/inspections",
        json={
            "drawing_id": drawing_id,
            "part_number": part_number,
            "serial": "SN-1001",
            "work_center": "Weld cell 2",
            "qty_inspected": 4,
            "defect_count": 1,
            "inspector_name": "R. Okafor",
            "photo_name": "weld.jpg",
        },
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["serial"] == "SN-1001"
    listed = client.get("/api/floor/inspections")
    assert listed.status_code == 200
    assert listed.json()[0]["inspector_name"] == "R. Okafor"


def test_floor_ask_looks_up_gage_and_plan(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_sample(client, headers)
    part_number = plan["drawing"]["part_number"]

    gage = client.post("/api/floor/ask", json={"question": "Where is MIC-001?"})
    assert gage.status_code == 200
    assert "MIC-001" in gage.json()["answer"]
    assert gage.json()["provenance"] == "FROM GAGE CRIB"

    asked = client.post("/api/floor/ask", json={"question": f"CTQ on {part_number}"})
    assert asked.status_code == 200
    assert asked.json()["provenance"] in {"FROM THE CONTROL PLAN", "FROM THE DRAWING"}


def test_accept_feature_sets_confidence(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_sample(client, headers)
    drawing_id = plan["drawing"]["id"]
    feature = plan["drawing"]["features"][0]
    patched = client.patch(
        f"/api/drawings/{drawing_id}/features/{feature['id']}",
        json={"accept": True},
        headers=headers,
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["confidence"] == 1.0
