from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import configure_engine, init_db
from app.main import app
from app.seed import seed_gages, seed_users_if_empty
from app.db import SessionLocal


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


def test_health_is_public(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_mutating_upload_requires_auth(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    with (SAMPLES / "bracket_rev_c.png").open("rb") as handle:
        response = client.post("/api/drawings/upload", files={"file": ("bracket_rev_c.png", handle, "image/png")})
    assert response.status_code == 401


def test_upload_rasterizes_multipage_pdf_and_process_uses_mock(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    with (SAMPLES / "nist_ctc_02.pdf").open("rb") as handle:
        uploaded = client.post(
            "/api/drawings/upload",
            files={"file": ("nist_ctc_02.pdf", handle, "application/pdf")},
            headers=headers,
        )
    assert uploaded.status_code == 200, uploaded.text
    drawing = uploaded.json()
    assert drawing["page_count"] == 3
    preview = client.get(f"/api/drawings/{drawing['id']}/previews/2", headers=headers)
    assert preview.status_code == 200
    assert preview.headers["content-type"].startswith("image/png")
    processed = client.post(f"/api/drawings/{drawing['id']}/process", headers=headers)
    assert processed.status_code == 200, processed.text
    body = processed.json()
    assert body["drawing"]["part_number"] == "NIST-CTC-02"
    sheets = {feature["sheet"] for feature in body["drawing"]["features"]}
    assert 1 in sheets and 3 in sheets
    assert body["drawing"]["preview_paths"][0].startswith("/api/drawings/")


def test_reprocess_reextracts_nist_reference_dimension(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    with (SAMPLES / "nist_ctc_03.pdf").open("rb") as handle:
        uploaded = client.post(
            "/api/drawings/upload",
            files={"file": ("nist_ctc_03.pdf", handle, "application/pdf")},
            headers=headers,
        )
    drawing_id = uploaded.json()["id"]
    processed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert processed.status_code == 200, processed.text
    features = processed.json()["drawing"]["features"]
    reference = next(feature for feature in features if "reference" in feature["characteristic"].lower())
    assert reference["is_reference"] is True
    plan_item = next(
        item for item in processed.json()["plan"]["items"] if item["characteristic"] == reference["characteristic"]
    )
    missing = next(finding for finding in plan_item["findings"] if finding["rule_id"] == "MISSING_TOLERANCE")
    assert missing["result"] == "pass"
    assert plan_item["review_status"] == "auto_approved"


def test_live_vision_falls_back_without_calling_network(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    settings = get_settings()
    monkeypatch.setattr(settings, "vision_mode", "live")
    monkeypatch.setattr(settings, "openai_api_key", "")
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    with (SAMPLES / "valve_assy_rev_c.pdf").open("rb") as handle:
        uploaded = client.post(
            "/api/drawings/upload",
            files={"file": ("valve_assy_rev_c.pdf", handle, "application/pdf")},
            headers=headers,
        )
    drawing_id = uploaded.json()["id"]
    processed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert processed.status_code == 200
    drawing = processed.json()["drawing"]
    assert drawing["vision_fallback"] is True
    assert drawing["page_count"] == 2
    assert drawing["part_number"] == "VLV-9012"


def test_csv_import_and_reseed_require_admin(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    qe = _login(client, "qe", "qe-demo")
    admin = _login(client, "admin", "admin-demo")
    csv_bytes = (
        b"gage_id,name,gage_type,units,range_min,range_max,resolution,uncertainty,status\n"
        b"TMP-001,Temp gage,caliper,in,0,3,0.001,0.001,available\n"
    )
    denied = client.post(
        "/api/gages/import",
        files={"file": ("gages.csv", csv_bytes, "text/csv")},
        headers={"Authorization": f"Bearer {qe}"},
    )
    assert denied.status_code == 403
    imported = client.post(
        "/api/gages/import",
        files={"file": ("gages.csv", csv_bytes, "text/csv")},
        headers={"Authorization": f"Bearer {admin}"},
    )
    assert imported.status_code == 200, imported.text
    assert imported.json()["imported"] == 1
    bad = client.post(
        "/api/gages/import?replace=true",
        files={"file": ("bad.csv", b"gage_id,name\nX,Y\n", "text/csv")},
        headers={"Authorization": f"Bearer {admin}"},
    )
    assert bad.status_code == 400
    reseed = client.post("/api/gages/reseed", headers={"Authorization": f"Bearer {admin}"})
    assert reseed.status_code == 200
    assert reseed.json()["replaced"] is True
    listed = client.get("/api/gages", headers={"Authorization": f"Bearer {admin}"})
    ids = {row["gage_id"] for row in listed.json()}
    assert "TMP-001" not in ids
    assert "SINE-01" in ids
