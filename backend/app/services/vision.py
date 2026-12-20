"""Vision-LLM extraction pipeline with mock fallback."""

from __future__ import annotations

import base64
import hashlib
import json
import re
from pathlib import Path
from typing import Any, Optional

import httpx
from PIL import Image

from app.config import Settings, get_settings
from app.schemas import ExtractionDocument, ExtractedFeatureIn


SAMPLE_ALIASES = {
    "bracket_rev_c": "bracket_rev_c.json",
    "bracket": "bracket_rev_c.json",
    "brk-4401": "bracket_rev_c.json",
    "shaft_rev_a": "shaft_rev_a.json",
    "shaft": "shaft_rev_a.json",
    "sft-2190": "shaft_rev_a.json",
    "housing_rev_b": "housing_rev_b.json",
    "housing": "housing_rev_b.json",
    "hsg-7712": "housing_rev_b.json",
    "flange_rev_a": "flange_rev_a.json",
    "flg-3308": "flange_rev_a.json",
    "cover_plate_rev_b": "cover_plate_rev_b.json",
    "cover_plate": "cover_plate_rev_b.json",
    "cvr-1180": "cover_plate_rev_b.json",
    "nist_ctc_01": "nist_ctc_01.json",
    "nist_ctc_01_asme1_rd": "nist_ctc_01.json",
    "nist_ctc_02": "nist_ctc_02.json",
    "nist_ctc_02_asme1_rc": "nist_ctc_02.json",
    "nist_ctc_03": "nist_ctc_03.json",
    "nist_ctc_03_asme1_rc": "nist_ctc_03.json",
    "nist_ctc3": "nist_ctc_03.json",
    "manifold_rev_a": "manifold_rev_a.json",
    "manifold": "manifold_rev_a.json",
    "mfd-5520": "manifold_rev_a.json",
    "spindle_rev_b": "spindle_rev_b.json",
    "spindle": "spindle_rev_b.json",
    "spn-7741": "spindle_rev_b.json",
    "valve_assy_rev_c": "valve_assy_rev_c.json",
    "valve_assy": "valve_assy_rev_c.json",
    "vlv-9012": "valve_assy_rev_c.json",
}


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _load_sample(settings: Settings, filename: str) -> Optional[dict[str, Any]]:
    path = settings.sample_drawings_dir / filename
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def _match_sample(settings: Settings, original_filename: str, file_hash: str) -> Optional[dict[str, Any]]:
    stem = Path(original_filename).stem.lower().replace(" ", "_")
    for alias, sample_name in SAMPLE_ALIASES.items():
        if alias in stem:
            data = _load_sample(settings, sample_name)
            if data:
                return data
    hash_map_path = settings.sample_drawings_dir / "hashes.json"
    if hash_map_path.exists():
        mapping = json.loads(hash_map_path.read_text(encoding="utf-8"))
        sample_name = mapping.get(file_hash)
        if sample_name:
            return _load_sample(settings, sample_name)
    for sample_path in sorted(settings.sample_drawings_dir.glob("*.json")):
        if sample_path.name == "hashes.json":
            continue
        data = json.loads(sample_path.read_text(encoding="utf-8"))
        aliases = [a.lower() for a in data.get("filename_aliases", [])]
        if original_filename.lower() in aliases or stem in {Path(a).stem.lower() for a in aliases}:
            return data
    return None


def _heuristic_extract(path: Path, original_filename: str) -> dict[str, Any]:
    """Lightweight mock extractor for unknown uploads. Always returns structured JSON."""
    stem = Path(original_filename).stem
    guessed_units = "mm" if re.search(r"mm|metric", original_filename, re.I) else "in"
    width = height = None
    try:
        preview = path if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"} else None
        if preview is not None:
            with Image.open(preview) as image:
                width, height = image.size
    except OSError:
        width = height = None

    size_hint = 2.5 if guessed_units == "in" else 63.5
    if width and height:
        size_hint = round((max(width, height) / 400.0) * (1.0 if guessed_units == "in" else 25.4), 3)

    features = [
        ExtractedFeatureIn(
            id="H1",
            characteristic="Overall length (heuristic)",
            feature_type="linear",
            nominal=size_hint,
            unit=guessed_units,
            tolerance_plus=0.010 if guessed_units == "in" else 0.25,
            tolerance_minus=0.010 if guessed_units == "in" else 0.25,
            tolerance_type="bilateral",
            is_ctq=False,
            confidence=0.62,
            notes="Heuristic mock extraction; confirm against the drawing.",
            sheet=1,
        ),
        ExtractedFeatureIn(
            id="H2",
            characteristic="Primary hole diameter (heuristic)",
            feature_type="hole",
            nominal=0.250 if guessed_units == "in" else 6.35,
            unit=guessed_units,
            tolerance_plus=0.0005 if guessed_units == "in" else 0.013,
            tolerance_minus=0.0005 if guessed_units == "in" else 0.013,
            tolerance_type="bilateral",
            is_ctq=True,
            confidence=0.58,
            notes="Low-confidence heuristic hole; review required.",
            sheet=1,
        ),
        ExtractedFeatureIn(
            id="H3",
            characteristic="Mounting hole true position (heuristic)",
            feature_type="gdnt_position",
            nominal=0.250 if guessed_units == "in" else 6.35,
            unit=guessed_units,
            gdnt_symbol="position",
            gdnt_value=0.010 if guessed_units == "in" else 0.25,
            datums=[],
            is_ctq=True,
            confidence=0.51,
            notes="Datum references were not recovered by the heuristic extractor.",
            sheet=1,
        ),
        ExtractedFeatureIn(
            id="H4",
            characteristic="Thickness (heuristic, missing tolerance)",
            feature_type="linear",
            nominal=0.375 if guessed_units == "in" else 9.5,
            unit=guessed_units,
            is_ctq=False,
            confidence=0.70,
            notes="Tolerance block was not detected.",
            sheet=1,
        ),
    ]
    doc = ExtractionDocument(
        part_number=re.sub(r"[^A-Za-z0-9-]", "", stem.upper())[:16] or "UNKNOWN",
        drawing_rev="UNK",
        title=stem.replace("_", " ").title(),
        units=guessed_units,
        datums=["A"],
        filename_aliases=[original_filename],
        sheet_count=1,
        features=features,
    )
    return doc.model_dump()


def _encode_png(path: Path) -> tuple[str, str]:
    return "image/png", base64.b64encode(path.read_bytes()).decode("ascii")


def _page_payloads(path: Path, preview_paths: Optional[list[Path]] = None) -> list[tuple[str, str]]:
    pages = [item for item in (preview_paths or []) if item.exists()]
    if pages:
        return [_encode_png(page) for page in pages]
    suffix = path.suffix.lower()
    if suffix in {".png", ".jpg", ".jpeg", ".webp"}:
        mime = "image/png" if suffix == ".png" else "image/jpeg"
        return [(mime, base64.b64encode(path.read_bytes()).decode("ascii"))]
    sibling = path.with_suffix(".png")
    if sibling.exists():
        return [_encode_png(sibling)]
    raise RuntimeError("Live vision requires rasterized page previews.")


def _call_live_vision(
    path: Path,
    settings: Settings,
    preview_paths: Optional[list[Path]] = None,
) -> dict[str, Any]:
    payloads = _page_payloads(path, preview_paths)
    prompt = (
        "You are extracting an inspection characteristic list from a manufacturing engineering drawing. "
        "The images are drawing sheets in order. Return ONLY JSON with keys: part_number, drawing_rev, "
        "title, units, datums, sheet_count, features. Each feature must include id, characteristic, "
        "feature_type, nominal, unit, tolerance_plus, tolerance_minus, tolerance_type, gdnt_symbol, "
        "gdnt_value, datums, is_ctq, confidence, notes, material_condition (MMC/LMC/RFS or null), "
        "is_reference, sheet, thread_internal, angle_method (sine_bar/cmm/protractor or null). "
        "Use unit 'deg' for angles. Mark parenthetical reference dimensions with is_reference true."
    )
    content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    for index, (mime, b64) in enumerate(payloads, start=1):
        content.append({"type": "text", "text": f"Sheet {index} of {len(payloads)}"})
        content.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
    body = {
        "model": settings.openai_vision_model,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "user", "content": content}],
        "temperature": 0,
    }
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=90.0) as client:
        response = client.post("https://api.openai.com/v1/chat/completions", headers=headers, json=body)
        response.raise_for_status()
        payload = response.json()
    raw = payload["choices"][0]["message"]["content"]
    parsed = json.loads(raw)
    document = ExtractionDocument.model_validate(parsed)
    return document.model_dump()


def extract_drawing(
    path: Path,
    original_filename: str,
    file_hash: str,
    settings: Optional[Settings] = None,
    preview_paths: Optional[list[Path]] = None,
) -> tuple[dict[str, Any], str, bool, Optional[str]]:
    """Return extraction JSON, mode used, fallback flag, and fallback reason."""
    settings = settings or get_settings()
    requested = settings.vision_mode.lower().strip() or "mock"

    def mock_extract() -> dict[str, Any]:
        sample = _match_sample(settings, original_filename, file_hash)
        if sample:
            ExtractionDocument.model_validate(sample)
            return sample
        preview = preview_paths[0] if preview_paths else path
        return _heuristic_extract(preview, original_filename)

    if requested == "live":
        if not settings.openai_api_key.strip():
            data = mock_extract()
            return data, "mock", True, "VISION_MODE=live but OPENAI_API_KEY is not set."
        try:
            data = _call_live_vision(path, settings, preview_paths=preview_paths)
            return data, "live", False, None
        except Exception as exc:  # noqa: BLE001 — live failures must fall back
            data = mock_extract()
            return data, "mock", True, f"Live vision call failed: {exc}"

    data = mock_extract()
    return data, "mock", False, None
