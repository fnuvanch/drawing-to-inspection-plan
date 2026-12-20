"""CSV import and validation for shop gage inventory."""

from __future__ import annotations

import csv
import io
from datetime import date, datetime
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import ControlPlanItem, Gage, ReviewDecision


REQUIRED_FIELDS = (
    "gage_id",
    "name",
    "gage_type",
    "units",
    "range_min",
    "range_max",
    "resolution",
    "uncertainty",
)
ALLOWED_STATUS = {"available", "cal_overdue", "in_use"}
ALLOWED_UNITS = {"in", "mm", "deg"}


def _parse_float(value: str, field: str, row_number: int, errors: list[str]) -> Optional[float]:
    try:
        return float(value)
    except (TypeError, ValueError):
        errors.append(f"Row {row_number}: {field} must be numeric.")
        return None


def _parse_date(value: str, row_number: int, errors: list[str]) -> Optional[date]:
    text = (value or "").strip()
    if not text:
        return None
    for fmt in ("%Y-%m-%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    errors.append(f"Row {row_number}: calibration_due must be YYYY-MM-DD.")
    return None


def parse_gage_csv(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    errors: list[str] = []
    reader = csv.DictReader(io.StringIO(content))
    if reader.fieldnames is None:
        return [], ["CSV is missing a header row."]
    headers = {name.strip() for name in reader.fieldnames if name}
    missing = [field for field in REQUIRED_FIELDS if field not in headers]
    if missing:
        return [], [f"CSV is missing required columns: {', '.join(missing)}."]

    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for index, raw in enumerate(reader, start=2):
        gage_id = (raw.get("gage_id") or "").strip()
        name = (raw.get("name") or "").strip()
        gage_type = (raw.get("gage_type") or "").strip()
        units = (raw.get("units") or "").strip().lower()
        status = (raw.get("status") or "available").strip() or "available"
        location = (raw.get("location") or "Gage crib").strip() or "Gage crib"
        notes = (raw.get("notes") or "").strip() or None
        if not gage_id:
            errors.append(f"Row {index}: gage_id is required.")
            continue
        if gage_id in seen:
            errors.append(f"Row {index}: duplicate gage_id {gage_id}.")
            continue
        seen.add(gage_id)
        if not name:
            errors.append(f"Row {index}: name is required.")
        if not gage_type:
            errors.append(f"Row {index}: gage_type is required.")
        if units not in ALLOWED_UNITS:
            errors.append(f"Row {index}: units must be in, mm, or deg.")
        if status not in ALLOWED_STATUS:
            errors.append(f"Row {index}: status must be available, cal_overdue, or in_use.")
        range_min = _parse_float(raw.get("range_min") or "", "range_min", index, errors)
        range_max = _parse_float(raw.get("range_max") or "", "range_max", index, errors)
        resolution = _parse_float(raw.get("resolution") or "", "resolution", index, errors)
        uncertainty = _parse_float(raw.get("uncertainty") or "", "uncertainty", index, errors)
        calibration_due = _parse_date(raw.get("calibration_due") or "", index, errors)
        if range_min is not None and range_max is not None and range_min > range_max:
            errors.append(f"Row {index}: range_min cannot exceed range_max.")
        if resolution is not None and resolution <= 0:
            errors.append(f"Row {index}: resolution must be greater than zero.")
        if uncertainty is not None and uncertainty < 0:
            errors.append(f"Row {index}: uncertainty cannot be negative.")
        if None in {range_min, range_max, resolution, uncertainty} or not name or not gage_type:
            continue
        rows.append(
            {
                "gage_id": gage_id,
                "name": name,
                "gage_type": gage_type,
                "units": units,
                "range_min": range_min,
                "range_max": range_max,
                "resolution": resolution,
                "uncertainty": uncertainty,
                "calibration_due": calibration_due,
                "location": location,
                "status": status,
                "notes": notes,
            }
        )
    if not rows and not errors:
        errors.append("CSV contains no gage rows.")
    return rows, errors


def _detach_gage_references(db: Session) -> None:
    db.query(ControlPlanItem).update({ControlPlanItem.selected_gage_id: None}, synchronize_session=False)
    db.query(ReviewDecision).update({ReviewDecision.override_gage_id: None}, synchronize_session=False)
    db.flush()


def import_gages(db: Session, rows: list[dict[str, Any]], replace: bool = False) -> tuple[int, int]:
    imported = 0
    updated = 0
    if replace:
        _detach_gage_references(db)
        db.query(Gage).delete()
        db.flush()
        for row in rows:
            db.add(Gage(**row))
            imported += 1
        db.commit()
        return imported, updated

    existing = {gage.gage_id: gage for gage in db.query(Gage).all()}
    for row in rows:
        current = existing.get(row["gage_id"])
        if current is None:
            db.add(Gage(**row))
            imported += 1
            continue
        for key, value in row.items():
            setattr(current, key, value)
        updated += 1
    db.commit()
    return imported, updated
