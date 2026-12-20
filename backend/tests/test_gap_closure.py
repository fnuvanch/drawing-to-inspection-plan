from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import SessionLocal, configure_engine, init_db
from app.main import app
from app.models import ExtractedFeature
from app.seed import seed_gages, seed_users_if_empty
from app.services.view_parser import parse_plain_english

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def _client(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
    upload_dir = tmp_path / "uploads"
    photo_dir = tmp_path / "photos"
    upload_dir.mkdir()
    photo_dir.mkdir()
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    get_settings.cache_clear()
    settings = get_settings()
    monkeypatch.setattr(settings, "upload_dir", upload_dir)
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


def _process_named(client: TestClient, headers: dict[str, str], filename: str, content_type: str) -> dict:
    with (SAMPLES / filename).open("rb") as handle:
        uploaded = client.post(
            "/api/drawings/upload",
            files={"file": (filename, handle, content_type)},
            headers=headers,
        )
    assert uploaded.status_code == 200, uploaded.text
    drawing_id = uploaded.json()["id"]
    processed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert processed.status_code == 200, processed.text
    return processed.json()


def _approve_pending(client: TestClient, headers: dict[str, str]) -> None:
    queue = client.get("/api/review-queue", headers=headers)
    assert queue.status_code == 200
    for item in queue.json():
        approved = client.post(f"/api/review/{item['id']}/approve", json={}, headers=headers)
        assert approved.status_code == 200, approved.text


def test_plain_english_parser_handles_combinations_and_synonyms():
    ctq_nist = parse_plain_english("show CTQ flags on nist")
    assert ctq_nist.ctq is True
    assert ctq_nist.nist is True
    assert ctq_nist.status == "pending"
    assert ctq_nist.source == "local"

    approved = parse_plain_english("approved plans")
    assert approved.status == "approved"

    overdue = parse_plain_english("cal overdue gages")
    assert overdue.cal_overdue is True

    low = parse_plain_english("low confidence")
    assert low.low_confidence is True

    sheet = parse_plain_english("sheet 2")
    assert sheet.sheet == 2

    grouped = parse_plain_english("group by rule")
    assert grouped.group_by == "rule"


def test_view_interpret_uses_local_parser_without_key(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    response = client.post("/api/views/interpret", json={"query": "show CTQ flags on nist"}, headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "local"
    assert body["ctq"] is True
    assert body["nist"] is True
    assert "locally" in body["note"].lower()


def test_view_interpret_uses_llm_when_key_present(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    settings = get_settings()
    monkeypatch.setattr(settings, "openai_api_key", "sk-test")

    def fake_interpret(query, settings=None):
        from app.services.view_parser import ParsedView

        return ParsedView(
            status="pending",
            ctq=True,
            nist=True,
            source="llm",
            note="Interpreted by LLM.",
        )

    monkeypatch.setattr("app.routers.views.interpret_view", fake_interpret)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    response = client.post("/api/views/interpret", json={"query": "show CTQ flags on nist"}, headers=headers)
    assert response.status_code == 200, response.text
    assert response.json()["source"] == "llm"


def test_confirm_release_persists_and_invalidates(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_named(client, headers, "bracket_rev_c.png", "image/png")
    drawing_id = plan["drawing"]["id"]
    _approve_pending(client, headers)

    blocked = client.get(f"/api/control-plans/{drawing_id}/export.xlsx", headers=headers)
    assert blocked.status_code == 409

    released = client.post(f"/api/control-plans/{drawing_id}/release", headers=headers)
    assert released.status_code == 200, released.text
    assert released.json()["released"] is True
    assert released.json()["released_by"]

    reloaded = client.get(f"/api/control-plans/{drawing_id}", headers=headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["released"] is True
    assert reloaded.json()["export_ready"] is True

    exported = client.get(f"/api/control-plans/{drawing_id}/export.xlsx", headers=headers)
    assert exported.status_code == 200

    reprocessed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert reprocessed.status_code == 200
    after = client.get(f"/api/control-plans/{drawing_id}", headers=headers)
    assert after.json()["released"] is False


def test_review_decision_invalidates_release(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_named(client, headers, "bracket_rev_c.png", "image/png")
    drawing_id = plan["drawing"]["id"]
    _approve_pending(client, headers)
    released = client.post(f"/api/control-plans/{drawing_id}/release", headers=headers)
    assert released.status_code == 200, released.text

    items = client.get(f"/api/control-plans/{drawing_id}", headers=headers).json()["items"]
    target = next((item for item in items if item["review_status"] == "approved"), items[0])
    rejected = client.post(f"/api/review/{target['id']}/reject", json={"comment": "recheck"}, headers=headers)
    assert rejected.status_code == 200, rejected.text
    after = client.get(f"/api/control-plans/{drawing_id}", headers=headers)
    assert after.json()["released"] is False


def test_accept_confidence_reruns_rules_and_clears_low_confidence(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    png = (SAMPLES / "bracket_rev_c.png").read_bytes()
    uploaded = client.post(
        "/api/drawings/upload",
        files={"file": ("unknown_shop_print.png", BytesIO(png), "image/png")},
        headers=headers,
    )
    assert uploaded.status_code == 200, uploaded.text
    drawing_id = uploaded.json()["id"]
    processed = client.post(f"/api/drawings/{drawing_id}/process", headers=headers)
    assert processed.status_code == 200, processed.text
    feature = next(item for item in processed.json()["drawing"]["features"] if item["confidence"] < 0.75)
    plan_item = next(item for item in processed.json()["plan"]["items"] if item["feature_id"] == feature["id"])
    low = next(finding for finding in plan_item["findings"] if finding["rule_id"] == "LOW_CONFIDENCE_EXTRACTION")
    assert low["result"] == "fail"

    patched = client.patch(
        f"/api/drawings/{drawing_id}/features/{feature['id']}",
        json={"accept": True},
        headers=headers,
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["confidence"] == 1.0

    refreshed = client.get(f"/api/control-plans/{drawing_id}", headers=headers)
    assert refreshed.status_code == 200
    item = next(row for row in refreshed.json()["items"] if row["feature_id"] == feature["id"])
    low_after = next(finding for finding in item["findings"] if finding["rule_id"] == "LOW_CONFIDENCE_EXTRACTION")
    assert low_after["result"] == "pass"
    remaining_review = [finding for finding in item["findings"] if finding["requires_review"] and finding["result"] != "pass"]
    if not remaining_review:
        assert item["review_status"] == "auto_approved"


def test_floor_photo_upload_stores_and_serves_image(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    png = (SAMPLES / "bracket_rev_c.png").read_bytes()
    uploaded = client.post("/api/floor/photos", files={"file": ("weld.png", BytesIO(png), "image/png")})
    assert uploaded.status_code == 200, uploaded.text
    photo = uploaded.json()
    assert photo["url"].startswith("/api/floor/photos/")
    served = client.get(photo["url"])
    assert served.status_code == 200
    assert served.headers["content-type"].startswith("image/")
    assert served.content == png

    rejected = client.post("/api/floor/photos", files={"file": ("notes.txt", BytesIO(b"not-an-image"), "text/plain")})
    assert rejected.status_code == 400

    inspection = client.post(
        "/api/floor/inspections",
        json={
            "part_number": "BRK-4401",
            "serial": "SN-2002",
            "work_center": "Incoming",
            "qty_inspected": 1,
            "defect_count": 0,
            "inspector_name": "R. Okafor",
            "photo_id": photo["id"],
        },
    )
    assert inspection.status_code == 200, inspection.text
    assert inspection.json()["photo_id"] == photo["id"]
    assert inspection.json()["photo_url"] == photo["url"]


def test_ask_thread_persists_and_sms_webhook_replies(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    _process_named(client, headers, "bracket_rev_c.png", "image/png")

    asked = client.post("/api/floor/ask", json={"question": "Where is MIC-001?", "thread_id": "thread-demo"})
    assert asked.status_code == 200, asked.text
    assert asked.json()["thread_id"] == "thread-demo"
    assert len(asked.json()["messages"]) == 2

    reloaded = client.get("/api/floor/ask/thread-demo")
    assert reloaded.status_code == 200
    assert len(reloaded.json()) == 2
    assert reloaded.json()[0]["body"] == "Where is MIC-001?"

    sms = client.post("/api/floor/sms", json={"from": "+15555550100", "body": "cal overdue"})
    assert sms.status_code == 200, sms.text
    assert sms.json()["sms_ready"] is True
    assert "gage" in sms.json()["reply"].lower() or "cal" in sms.json()["reply"].lower()
    sms_thread = client.get("/api/floor/ask/sms:+15555550100")
    assert sms_thread.status_code == 200
    assert len(sms_thread.json()) == 2


def test_missing_sheet_defaults_to_one(tmp_path, monkeypatch):
    client = _client(tmp_path, monkeypatch)
    token = _login(client, "qe", "qe-demo")
    headers = {"Authorization": f"Bearer {token}"}
    plan = _process_named(client, headers, "bracket_rev_c.png", "image/png")
    drawing_id = plan["drawing"]["id"]
    db = SessionLocal()
    try:
        features = db.query(ExtractedFeature).filter(ExtractedFeature.drawing_id == drawing_id).all()
        for feature in features:
            feature.sheet = None
        db.commit()
    finally:
        db.close()

    detail = client.get(f"/api/drawings/{drawing_id}", headers=headers)
    assert detail.status_code == 200
    assert all(feature["sheet"] == 1 for feature in detail.json()["features"])
    refreshed = client.get(f"/api/control-plans/{drawing_id}", headers=headers)
    assert all(item["sheet"] == 1 for item in refreshed.json()["items"])
