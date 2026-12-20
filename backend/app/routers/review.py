from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from app.auth import get_current_user, require_quality_engineer
from app.db import get_db
from app.models import ControlPlanItem, Drawing, Gage, ReviewDecision, User
from app.schemas import ReviewDecisionIn, ReviewDecisionOut, ReviewQueueItemOut
from app.serializers import serialize_review_item
from app.services.release import invalidate_release
from app.services.tolerance import format_gdnt, format_tolerance


router = APIRouter(prefix="/api", tags=["review"])


def _load_item(db: Session, item_id: int) -> ControlPlanItem:
    item = (
        db.query(ControlPlanItem)
        .options(
            selectinload(ControlPlanItem.findings),
            selectinload(ControlPlanItem.selected_gage),
            selectinload(ControlPlanItem.drawing),
            selectinload(ControlPlanItem.feature),
        )
        .filter(ControlPlanItem.id == item_id)
        .first()
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Control plan item not found")
    return item


def _refresh_drawing_status(db: Session, drawing_id: int) -> None:
    drawing = db.query(Drawing).filter(Drawing.id == drawing_id).first()
    if drawing is None:
        return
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
    if pending:
        drawing.status = "in_review"
    elif rejected:
        drawing.status = "rejected"
    else:
        drawing.status = "approved"


@router.get("/review-queue", response_model=list[ReviewQueueItemOut])
def review_queue(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[ReviewQueueItemOut]:
    items = (
        db.query(ControlPlanItem)
        .options(
            selectinload(ControlPlanItem.findings),
            selectinload(ControlPlanItem.selected_gage),
            selectinload(ControlPlanItem.drawing),
        )
        .filter(ControlPlanItem.review_status == "pending_review")
        .order_by(ControlPlanItem.drawing_id, ControlPlanItem.item_number)
        .all()
    )
    return [serialize_review_item(item) for item in items]


@router.post("/review/{item_id}/approve", response_model=ReviewDecisionOut)
def approve_item(
    item_id: int,
    payload: ReviewDecisionIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_quality_engineer),
) -> ReviewDecisionOut:
    item = _load_item(db, item_id)
    if item.review_status not in {"pending_review", "rejected"}:
        raise HTTPException(status_code=400, detail="Item is not awaiting review.")
    if payload.override_gage_id is not None:
        gage = db.query(Gage).filter(Gage.id == payload.override_gage_id).first()
        if gage is None:
            raise HTTPException(status_code=400, detail="Override gage not found.")
        item.selected_gage_id = gage.id
        item.method_gage = f"{gage.name} ({gage.gage_id})"
        item.match_rationale = (
            (item.match_rationale or "")
            + f" Quality engineer override to {gage.gage_id}."
        )
        if item.feature:
            item.tolerance_display = format_tolerance(item.feature)
            item.gdnt_display = format_gdnt(item.feature)
    item.review_status = "approved"
    item.requires_review = False
    decision = ReviewDecision(
        plan_item_id=item.id,
        decision="approve",
        comment=payload.comment,
        override_gage_id=payload.override_gage_id,
        decided_by=payload.decided_by or user.display_name,
    )
    db.add(decision)
    db.flush()
    invalidate_release(db, item.drawing_id)
    _refresh_drawing_status(db, item.drawing_id)
    db.commit()
    db.refresh(decision)
    return ReviewDecisionOut.model_validate(decision)


@router.post("/review/{item_id}/reject", response_model=ReviewDecisionOut)
def reject_item(
    item_id: int,
    payload: ReviewDecisionIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_quality_engineer),
) -> ReviewDecisionOut:
    item = _load_item(db, item_id)
    if item.review_status not in {"pending_review", "approved"}:
        raise HTTPException(status_code=400, detail="Item cannot be rejected in its current status.")
    item.review_status = "rejected"
    decision = ReviewDecision(
        plan_item_id=item.id,
        decision="reject",
        comment=payload.comment,
        override_gage_id=payload.override_gage_id,
        decided_by=payload.decided_by or user.display_name,
    )
    db.add(decision)
    db.flush()
    invalidate_release(db, item.drawing_id)
    _refresh_drawing_status(db, item.drawing_id)
    db.commit()
    db.refresh(decision)
    return ReviewDecisionOut.model_validate(decision)
