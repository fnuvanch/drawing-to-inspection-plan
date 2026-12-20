"""Persist and invalidate inspection-control-plan release sign-off."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models import ControlPlanItem, Drawing, PlanRelease, User


def drawing_flags_cleared(db: Session, drawing_id: int) -> bool:
    pending = (
        db.query(ControlPlanItem)
        .filter(
            ControlPlanItem.drawing_id == drawing_id,
            ControlPlanItem.review_status == "pending_review",
        )
        .count()
    )
    rejected = (
        db.query(ControlPlanItem)
        .filter(
            ControlPlanItem.drawing_id == drawing_id,
            ControlPlanItem.review_status == "rejected",
        )
        .count()
    )
    total = db.query(ControlPlanItem).filter(ControlPlanItem.drawing_id == drawing_id).count()
    return total > 0 and pending == 0 and rejected == 0


def get_release(db: Session, drawing_id: int) -> Optional[PlanRelease]:
    return db.query(PlanRelease).filter(PlanRelease.drawing_id == drawing_id).first()


def drawing_is_released(db: Session, drawing_id: int) -> bool:
    return get_release(db, drawing_id) is not None


def drawing_export_ready(db: Session, drawing_id: int) -> bool:
    return drawing_flags_cleared(db, drawing_id) and drawing_is_released(db, drawing_id)


def invalidate_release(db: Session, drawing_id: int) -> None:
    row = get_release(db, drawing_id)
    if row is not None:
        db.delete(row)
        db.flush()


def confirm_release(db: Session, drawing: Drawing, user: User) -> PlanRelease:
    if not drawing_flags_cleared(db, drawing.id):
        raise ValueError("Release is blocked until every flagged item is approved and no items remain rejected.")
    existing = get_release(db, drawing.id)
    if existing is not None:
        return existing
    row = PlanRelease(
        drawing_id=drawing.id,
        released_by=user.display_name,
        released_by_user_id=user.id,
        released_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(row)
    db.flush()
    drawing.status = "approved"
    return row
