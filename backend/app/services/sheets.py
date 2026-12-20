"""Fill omitted drawing sheet numbers so review surfaces never show a blank sheet."""

from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import ControlPlanItem, Drawing, ExtractedFeature
from app.services.vision import _match_sample


def infer_sheet_number(
    sheet: Optional[int],
    page_count: int,
    feature_key: Optional[str] = None,
    sample_sheets: Optional[dict[str, int]] = None,
    extraction_sheets: Optional[dict[str, int]] = None,
) -> int:
    if sheet is not None and sheet > 0:
        if page_count > 0:
            return min(sheet, page_count)
        return sheet
    if feature_key and extraction_sheets and feature_key in extraction_sheets:
        return extraction_sheets[feature_key]
    if feature_key and sample_sheets and feature_key in sample_sheets:
        inferred = sample_sheets[feature_key]
        if page_count > 0:
            return min(max(inferred, 1), page_count)
        return inferred
    return 1


def _sheets_from_features(features: list[dict[str, Any]]) -> dict[str, int]:
    mapping: dict[str, int] = {}
    for item in features:
        key = str(item.get("id") or item.get("feature_key") or "")
        sheet = item.get("sheet")
        if key and isinstance(sheet, int) and sheet > 0:
            mapping[key] = sheet
    return mapping


def sample_sheet_map(drawing: Drawing) -> dict[str, int]:
    settings = get_settings()
    sample = _match_sample(settings, drawing.original_filename, drawing.file_hash)
    if not sample:
        return {}
    features = sample.get("features") or []
    if not isinstance(features, list):
        return {}
    return _sheets_from_features(features)


def extraction_sheet_map(drawing: Drawing) -> dict[str, int]:
    payload = drawing.extraction_json or {}
    features = payload.get("features") if isinstance(payload, dict) else None
    if not isinstance(features, list):
        return {}
    typed = [item for item in features if isinstance(item, dict)]
    return _sheets_from_features(typed)


def resolve_feature_sheet(drawing: Drawing, feature: ExtractedFeature) -> int:
    return infer_sheet_number(
        feature.sheet,
        drawing.page_count or 1,
        feature_key=feature.feature_key,
        sample_sheets=sample_sheet_map(drawing),
        extraction_sheets=extraction_sheet_map(drawing),
    )


def backfill_drawing_sheets(db: Session, drawing: Drawing) -> None:
    page_count = drawing.page_count or 1
    sample_sheets = sample_sheet_map(drawing)
    extraction_sheets = extraction_sheet_map(drawing)
    features = (
        db.query(ExtractedFeature).filter(ExtractedFeature.drawing_id == drawing.id).all()
        if drawing.features is None
        else list(drawing.features)
    )
    changed = False
    for feature in features:
        inferred = infer_sheet_number(
            feature.sheet,
            page_count,
            feature_key=feature.feature_key,
            sample_sheets=sample_sheets,
            extraction_sheets=extraction_sheets,
        )
        if feature.sheet != inferred:
            feature.sheet = inferred
            changed = True
    items = (
        db.query(ControlPlanItem).filter(ControlPlanItem.drawing_id == drawing.id).all()
        if drawing.plan_items is None
        else list(drawing.plan_items)
    )
    feature_by_id = {feature.id: feature for feature in features}
    for item in items:
        feature = feature_by_id.get(item.feature_id)
        inferred = feature.sheet if feature and feature.sheet else infer_sheet_number(
            item.sheet,
            page_count,
            feature_key=feature.feature_key if feature else None,
            sample_sheets=sample_sheets,
            extraction_sheets=extraction_sheets,
        )
        if item.sheet != inferred:
            item.sheet = inferred
            changed = True
    if drawing.extraction_json and isinstance(drawing.extraction_json, dict):
        payload = dict(drawing.extraction_json)
        raw_features = payload.get("features")
        if isinstance(raw_features, list):
            updated_features = []
            for raw in raw_features:
                if not isinstance(raw, dict):
                    updated_features.append(raw)
                    continue
                row = dict(raw)
                key = str(row.get("id") or "")
                current = row.get("sheet") if isinstance(row.get("sheet"), int) else None
                inferred = infer_sheet_number(
                    current,
                    page_count,
                    feature_key=key or None,
                    sample_sheets=sample_sheets,
                    extraction_sheets=extraction_sheets,
                )
                if row.get("sheet") != inferred:
                    row["sheet"] = inferred
                    changed = True
                updated_features.append(row)
            payload["features"] = updated_features
            drawing.extraction_json = payload
    if changed:
        db.flush()


def backfill_all_sheets(db: Session) -> None:
    drawings = db.query(Drawing).all()
    for drawing in drawings:
        backfill_drawing_sheets(db, drawing)
    db.commit()
