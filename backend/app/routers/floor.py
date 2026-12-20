"""Zero-login shop-floor surfaces: released plans, gage lookup, inspection submit, ask-the-plan."""

from __future__ import annotations

import time
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.db import get_db
from app.models import ControlPlanItem, Drawing, FloorChatMessage, FloorInspection, FloorPhoto, Gage
from app.schemas import (
    FloorAskIn,
    FloorAskOut,
    FloorChatMessageOut,
    FloorGageOut,
    FloorInspectionIn,
    FloorInspectionOut,
    FloorPhotoOut,
    FloorPlanItemOut,
    FloorPlanOut,
    FloorSmsIn,
    FloorSmsOut,
)
from app.services.control_plan import load_plan_items
from app.services.release import drawing_export_ready, drawing_flags_cleared, drawing_is_released

router = APIRouter(prefix="/api/floor", tags=["floor"])

ALLOWED_PHOTO_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
ALLOWED_PHOTO_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


def _plan_out(db: Session, drawing: Drawing) -> FloorPlanOut:
    items = load_plan_items(db, drawing.id)
    pending = sum(1 for item in items if item.review_status == "pending_review")
    released = drawing_is_released(db, drawing.id)
    return FloorPlanOut(
        drawing_id=drawing.id,
        part_number=drawing.part_number,
        drawing_rev=drawing.drawing_rev,
        title=drawing.title,
        export_ready=drawing_export_ready(db, drawing.id),
        released=released,
        pending_review_count=pending,
        items=[
            FloorPlanItemOut(
                item_number=item.item_number,
                characteristic=item.characteristic,
                nominal=item.nominal,
                unit=item.unit,
                tolerance_display=item.tolerance_display,
                method_gage=item.method_gage,
                sample_size=item.sample_size,
                sample_frequency=item.sample_frequency,
                is_ctq=item.is_ctq,
                sheet=item.sheet or 1,
            )
            for item in items
        ],
    )


def _inspection_out(row: FloorInspection) -> FloorInspectionOut:
    payload = FloorInspectionOut.model_validate(row)
    if row.photo_id:
        payload.photo_url = f"/api/floor/photos/{row.photo_id}"
    return payload


def _normalize_thread_id(thread_id: str | None, fallback_prefix: str = "ask") -> str:
    value = (thread_id or "").strip()
    if value:
        return value[:128]
    return f"{fallback_prefix}-{uuid4().hex[:12]}"


def _store_message(
    db: Session,
    thread_id: str,
    role: str,
    body: str,
    provenance: str | None = None,
    channel: str = "app",
    sender: str | None = None,
) -> FloorChatMessage:
    row = FloorChatMessage(
        thread_id=thread_id,
        role=role,
        body=body,
        provenance=provenance,
        channel=channel,
        sender=sender,
    )
    db.add(row)
    db.flush()
    return row


def _thread_messages(db: Session, thread_id: str) -> list[FloorChatMessageOut]:
    rows = (
        db.query(FloorChatMessage)
        .filter(FloorChatMessage.thread_id == thread_id)
        .order_by(FloorChatMessage.id)
        .all()
    )
    return [FloorChatMessageOut.model_validate(row) for row in rows]


@router.get("/plans", response_model=list[FloorPlanOut])
def list_floor_plans(db: Session = Depends(get_db)) -> list[FloorPlanOut]:
    drawings = (
        db.query(Drawing)
        .options(selectinload(Drawing.plan_items))
        .order_by(Drawing.id.desc())
        .all()
    )
    plans = [_plan_out(db, drawing) for drawing in drawings if drawing.plan_items]
    released = [plan for plan in plans if plan.released]
    return released or plans


@router.get("/plans/{drawing_id}", response_model=FloorPlanOut)
def get_floor_plan(drawing_id: int, db: Session = Depends(get_db)) -> FloorPlanOut:
    drawing = db.query(Drawing).filter(Drawing.id == drawing_id).first()
    if drawing is None:
        raise HTTPException(status_code=404, detail="Drawing not found")
    if not drawing.plan_items:
        raise HTTPException(status_code=404, detail="Control plan has not been built")
    return _plan_out(db, drawing)


@router.get("/gages", response_model=list[FloorGageOut])
def list_floor_gages(
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[FloorGageOut]:
    query = db.query(Gage)
    gages = query.order_by(Gage.gage_id).all()
    needle = (q or "").strip().lower()
    if needle:
        gages = [
            gage
            for gage in gages
            if needle in gage.gage_id.lower()
            or needle in gage.name.lower()
            or needle in gage.gage_type.lower()
            or needle in gage.location.lower()
        ]
    return [
        FloorGageOut(
            gage_id=gage.gage_id,
            name=gage.name,
            gage_type=gage.gage_type,
            units=gage.units,
            range_min=gage.range_min,
            range_max=gage.range_max,
            location=gage.location,
            status=gage.status,
        )
        for gage in gages[:40]
    ]


@router.get("/inspections", response_model=list[FloorInspectionOut])
def list_inspections(db: Session = Depends(get_db)) -> list[FloorInspectionOut]:
    rows = db.query(FloorInspection).order_by(FloorInspection.id.desc()).limit(50).all()
    return [_inspection_out(row) for row in rows]


@router.post("/photos", response_model=FloorPhotoOut)
async def upload_floor_photo(file: UploadFile = File(...), db: Session = Depends(get_db)) -> FloorPhotoOut:
    settings = get_settings()
    original = file.filename or "photo.jpg"
    suffix = Path(original).suffix.lower()
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_PHOTO_TYPES and suffix not in ALLOWED_PHOTO_SUFFIXES:
        raise HTTPException(status_code=400, detail="Upload a JPEG, PNG, or WebP photo.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Photo file is empty.")
    if len(content) > settings.photo_max_bytes:
        raise HTTPException(status_code=400, detail="Photo must be 8 MB or smaller.")
    if content_type not in ALLOWED_PHOTO_TYPES:
        content_type = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }.get(suffix, "application/octet-stream")
    if content_type not in ALLOWED_PHOTO_TYPES:
        raise HTTPException(status_code=400, detail="Upload a JPEG, PNG, or WebP photo.")
    settings.photo_dir.mkdir(parents=True, exist_ok=True)
    stored_suffix = ALLOWED_PHOTO_TYPES.get(content_type, suffix or ".jpg")
    stored_name = f"{uuid4().hex}{stored_suffix}"
    stored_path = settings.photo_dir / stored_name
    stored_path.write_bytes(content)
    row = FloorPhoto(
        original_filename=original,
        stored_path=str(stored_path),
        content_type=content_type,
        byte_size=len(content),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return FloorPhotoOut(
        id=row.id,
        original_filename=row.original_filename,
        content_type=row.content_type,
        byte_size=row.byte_size,
        url=f"/api/floor/photos/{row.id}",
    )


@router.get("/photos/{photo_id}")
def get_floor_photo(photo_id: int, db: Session = Depends(get_db)) -> FileResponse:
    row = db.query(FloorPhoto).filter(FloorPhoto.id == photo_id).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    path = Path(row.stored_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Photo file is missing")
    return FileResponse(path, media_type=row.content_type, filename=row.original_filename)


@router.post("/inspections", response_model=FloorInspectionOut)
def submit_inspection(payload: FloorInspectionIn, db: Session = Depends(get_db)) -> FloorInspectionOut:
    part_number = payload.part_number.strip()
    serial = payload.serial.strip()
    work_center = payload.work_center.strip()
    if not part_number or not serial or not work_center:
        raise HTTPException(status_code=400, detail="Part number, serial, and work center are required.")
    if payload.drawing_id is not None:
        drawing = db.query(Drawing).filter(Drawing.id == payload.drawing_id).first()
        if drawing is None:
            raise HTTPException(status_code=404, detail="Drawing not found")
    photo_name = payload.photo_name
    photo_path = None
    photo_content_type = None
    photo_id = payload.photo_id
    if photo_id is not None:
        photo = db.query(FloorPhoto).filter(FloorPhoto.id == photo_id).first()
        if photo is None:
            raise HTTPException(status_code=404, detail="Photo not found")
        photo_name = photo.original_filename
        photo_path = photo.stored_path
        photo_content_type = photo.content_type
    row = FloorInspection(
        drawing_id=payload.drawing_id,
        part_number=part_number,
        serial=serial,
        work_center=work_center,
        qty_inspected=payload.qty_inspected,
        defect_count=payload.defect_count,
        inspector_name=payload.inspector_name.strip() or "Floor inspector",
        photo_name=photo_name,
        photo_id=photo_id,
        photo_path=photo_path,
        photo_content_type=photo_content_type,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _inspection_out(row)


def _answer_question(db: Session, question: str) -> tuple[str, str]:
    text = question.strip().lower()
    if not text:
        return "Ask for a gage, a part number, CTQs, plan status, or cal-overdue tools.", "FROM THE SHOP DESK"

    gages = db.query(Gage).order_by(Gage.gage_id).all()
    drawings = (
        db.query(Drawing)
        .options(selectinload(Drawing.plan_items).selectinload(ControlPlanItem.selected_gage))
        .all()
    )

    if text in {"help", "?", "what can you do", "commands"}:
        return (
            "Ask for a gage ID (MIC-001), a part number, CTQs on a plan, plan status, or which gages are cal-overdue.",
            "FROM THE SHOP DESK",
        )

    if "cal" in text and ("overdue" in text or "due" in text):
        overdue = [gage for gage in gages if gage.status == "cal_overdue"]
        if not overdue:
            return "No gages are calibration-overdue in the crib right now.", "FROM GAGE CRIB"
        names = ", ".join(f"{gage.gage_id} ({gage.name})" for gage in overdue[:8])
        extra = f" and {len(overdue) - 8} more" if len(overdue) > 8 else ""
        return f"{len(overdue)} gage(s) are cal-overdue: {names}{extra}.", "FROM GAGE CRIB"

    for gage in gages:
        if gage.gage_id.lower() in text or gage.name.lower() in text:
            due = gage.calibration_due.isoformat() if gage.calibration_due else "unknown"
            return (
                f"{gage.gage_id}: {gage.name}. Range {gage.range_min}–{gage.range_max} {gage.units}. "
                f"Location {gage.location}. Status {gage.status.replace('_', ' ')}. Cal due {due}.",
                "FROM GAGE CRIB",
            )

    matched_drawing = None
    for drawing in drawings:
        part = (drawing.part_number or "").lower()
        title = (drawing.title or "").lower()
        filename = drawing.original_filename.lower()
        if part and part in text:
            matched_drawing = drawing
            break
        if title and title in text:
            matched_drawing = drawing
            break
        if filename and filename.split(".")[0] in text:
            matched_drawing = drawing
            break

    if matched_drawing is None:
        for drawing in drawings:
            for token in text.replace("?", " ").split():
                if len(token) >= 4 and drawing.part_number and token in drawing.part_number.lower():
                    matched_drawing = drawing
                    break
            if matched_drawing:
                break

    if matched_drawing is not None:
        items = load_plan_items(db, matched_drawing.id)
        if "ctq" in text:
            ctqs = [item for item in items if item.is_ctq]
            if not ctqs:
                return f"{matched_drawing.part_number} has no CTQ characteristics on the plan.", "FROM THE CONTROL PLAN"
            lines = [
                f"#{item.item_number} sheet {item.sheet or 1} {item.characteristic}: {item.method_gage}, sample {item.sample_size}"
                for item in ctqs[:8]
            ]
            return (
                f"{matched_drawing.part_number} CTQ checks:\n" + "\n".join(lines),
                "FROM THE CONTROL PLAN",
            )
        if "status" in text or "released" in text or "ready" in text:
            pending = sum(1 for item in items if item.review_status == "pending_review")
            released = drawing_is_released(db, matched_drawing.id)
            flags_cleared = drawing_flags_cleared(db, matched_drawing.id)
            if released:
                status = "released"
            elif flags_cleared:
                status = "flags cleared, waiting for Confirm release"
            else:
                status = f"{pending} flag(s) still in review"
            return (
                f"{matched_drawing.part_number} Rev {matched_drawing.drawing_rev or '1'} · "
                f"{matched_drawing.title or matched_drawing.original_filename}. "
                f"{len(items)} plan items. Status: {status}.",
                "FROM THE CONTROL PLAN",
            )
        if "gage" in text or "how" in text or "inspect" in text or "check" in text:
            lines = [
                f"#{item.item_number} {item.characteristic} → {item.method_gage}"
                for item in items[:8]
            ]
            return (
                f"{matched_drawing.part_number} Rev {matched_drawing.drawing_rev or '1'} inspection methods:\n"
                + "\n".join(lines),
                "FROM THE CONTROL PLAN",
            )
        pending = sum(1 for item in items if item.review_status == "pending_review")
        released = drawing_is_released(db, matched_drawing.id)
        status = "released" if released else f"{pending} flag(s) still in review"
        return (
            f"{matched_drawing.part_number} Rev {matched_drawing.drawing_rev or '1'} · {matched_drawing.title or matched_drawing.original_filename}. "
            f"{len(items)} plan items. Status: {status}.",
            "FROM THE DRAWING",
        )

    if "plan" in text or "released" in text or "status" in text:
        ready_ids = [drawing for drawing in drawings if drawing.plan_items and drawing_is_released(db, drawing.id)]
        if not ready_ids:
            waiting = [drawing for drawing in drawings if drawing.plan_items and drawing_flags_cleared(db, drawing.id)]
            if waiting:
                names = ", ".join(f"{drawing.part_number or drawing.original_filename}" for drawing in waiting[:8])
                return f"Flags are clear on {names}, but Confirm release is still required.", "FROM THE CONTROL PLAN"
            return "No control plan is released yet. Clear the review queue and confirm release.", "FROM THE CONTROL PLAN"
        names = ", ".join(
            f"{drawing.part_number or drawing.original_filename}" for drawing in ready_ids[:8]
        )
        return f"Released plans: {names}.", "FROM THE CONTROL PLAN"

    if "ctq" in text:
        lines = []
        for drawing in drawings:
            if not drawing.plan_items:
                continue
            ctqs = [item for item in load_plan_items(db, drawing.id) if item.is_ctq]
            if ctqs:
                lines.append(f"{drawing.part_number or drawing.original_filename}: {len(ctqs)} CTQ")
        if not lines:
            return "No CTQ characteristics are on the desk yet.", "FROM THE CONTROL PLAN"
        return "CTQ counts:\n" + "\n".join(lines[:8]), "FROM THE CONTROL PLAN"

    return (
        "I can look up a gage ID, a part number, CTQs on a plan, plan status, or which gages are cal-overdue. "
        "This kiosk uses shop data only; it does not call a live LLM.",
        "FROM THE SHOP DESK",
    )


def _ask_and_store(
    db: Session,
    question: str,
    thread_id: str,
    channel: str,
    sender: str | None,
) -> FloorAskOut:
    started = time.perf_counter()
    _store_message(db, thread_id, "user", question.strip(), channel=channel, sender=sender)
    answer, provenance = _answer_question(db, question)
    _store_message(db, thread_id, "system", answer, provenance=provenance, channel=channel, sender="QA-101")
    db.commit()
    latency_ms = max(12, int((time.perf_counter() - started) * 1000))
    return FloorAskOut(
        answer=answer,
        provenance=provenance,
        latency_ms=latency_ms,
        thread_id=thread_id,
        messages=_thread_messages(db, thread_id),
    )


@router.get("/ask/{thread_id}", response_model=list[FloorChatMessageOut])
def get_ask_thread(thread_id: str, db: Session = Depends(get_db)) -> list[FloorChatMessageOut]:
    return _thread_messages(db, thread_id)


@router.post("/ask", response_model=FloorAskOut)
def ask_the_plan(payload: FloorAskIn, db: Session = Depends(get_db)) -> FloorAskOut:
    thread_id = _normalize_thread_id(payload.thread_id)
    return _ask_and_store(db, payload.question, thread_id, "app", "kiosk")


@router.post("/sms", response_model=FloorSmsOut)
def inbound_sms(payload: FloorSmsIn, db: Session = Depends(get_db)) -> FloorSmsOut:
    """SMS-ready inbound webhook. Point a provider such as Twilio at this route later."""
    sender = payload.from_.strip() or "sms"
    body = payload.body.strip()
    if not body:
        raise HTTPException(status_code=400, detail="Message body is required.")
    thread_id = f"sms:{sender}"[:128]
    result = _ask_and_store(db, body, thread_id, "sms", sender)
    return FloorSmsOut(reply=result.answer, provenance=result.provenance, thread_id=thread_id, sms_ready=True)
