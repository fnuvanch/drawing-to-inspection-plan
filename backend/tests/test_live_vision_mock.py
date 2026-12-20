from pathlib import Path

from app.services.rasterize import rasterize_drawing
from app.services import vision


SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def test_live_vision_sends_all_preview_pages(tmp_path, monkeypatch):
    source = SAMPLES / "nist_ctc_02.pdf"
    previews = rasterize_drawing(source, tmp_path / "pages")
    captured: dict = {}

    def fake_call(path, settings, preview_paths=None):
        captured["preview_count"] = len(preview_paths or [])
        captured["path"] = path
        return {
            "part_number": "NIST-CTC-02",
            "drawing_rev": "C",
            "title": "NIST PMI Combined Test Case 2",
            "units": "mm",
            "datums": ["A"],
            "features": [
                {
                    "id": "C2-01",
                    "characteristic": "Foot hole diameter 2X",
                    "feature_type": "hole",
                    "nominal": 100.0,
                    "unit": "mm",
                    "sheet": 1,
                }
            ],
        }

    monkeypatch.setattr(vision, "_call_live_vision", fake_call)
    settings = vision.get_settings()
    monkeypatch.setattr(settings, "vision_mode", "live")
    monkeypatch.setattr(settings, "openai_api_key", "test-key")
    data, mode, fallback, reason = vision.extract_drawing(
        source,
        "nist_ctc_02.pdf",
        "unused",
        settings=settings,
        preview_paths=previews,
    )
    assert mode == "live"
    assert fallback is False
    assert reason is None
    assert captured["preview_count"] == 3
    assert data["part_number"] == "NIST-CTC-02"


def test_live_vision_failure_falls_back_to_mock(tmp_path, monkeypatch):
    source = SAMPLES / "nist_ctc_02.pdf"
    previews = rasterize_drawing(source, tmp_path / "pages")

    def boom(*_args, **_kwargs):
        raise RuntimeError("model timeout")

    monkeypatch.setattr(vision, "_call_live_vision", boom)
    settings = vision.get_settings()
    monkeypatch.setattr(settings, "vision_mode", "live")
    monkeypatch.setattr(settings, "openai_api_key", "test-key")
    data, mode, fallback, reason = vision.extract_drawing(
        source,
        "nist_ctc_02.pdf",
        "unused",
        settings=settings,
        preview_paths=previews,
    )
    assert mode == "mock"
    assert fallback is True
    assert reason is not None and "model timeout" in reason
    assert data["part_number"] == "NIST-CTC-02"
