from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session, selectinload

from app.auth import get_current_user, require_quality_engineer
from app.db import get_db
from app.models import Drawing, User
from app.schemas import ControlPlanOut, PlanReleaseOut
from app.serializers import serialize_control_plan
from app.services.control_plan import load_plan_items
from app.services.export_pdf import build_pdf
from app.services.export_xlsx import build_workbook
from app.services.release import confirm_release, drawing_export_ready, drawing_flags_cleared, get_release


router = APIRouter(prefix="/api/control-plans", tags=["control-plans"])


def _load_drawing(db: Session, drawing_id: int) -> Drawing:
    drawing = (
        db.query(Drawing)
        .options(selectinload(Drawing.features), selectinload(Drawing.plan_items))
        .filter(Drawing.id == drawing_id)
        .first()
    )
    if drawing is None:
        raise HTTPException(status_code=404, detail="Drawing not found")
    return drawing


def _require_export_ready(db: Session, drawing_id: int) -> None:
    if not drawing_flags_cleared(db, drawing_id):
        raise HTTPException(
            status_code=409,
            detail="Export is blocked until every flagged item is approved and no items remain rejected.",
        )
    if not drawing_export_ready(db, drawing_id):
        raise HTTPException(
            status_code=409,
            detail="Export is blocked until the plan is confirmed and released.",
        )


@router.get("/{drawing_id}", response_model=ControlPlanOut)
def get_control_plan(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> ControlPlanOut:
    drawing = _load_drawing(db, drawing_id)
    if not drawing.plan_items:
        raise HTTPException(status_code=404, detail="Control plan has not been built. Process the drawing first.")
    return serialize_control_plan(db, drawing)


@router.post("/{drawing_id}/release", response_model=PlanReleaseOut)
def release_control_plan(
    drawing_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_quality_engineer),
) -> PlanReleaseOut:
    drawing = _load_drawing(db, drawing_id)
    if not drawing.plan_items:
        raise HTTPException(status_code=404, detail="Control plan has not been built. Process the drawing first.")
    try:
        confirm_release(db, drawing, user)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    db.commit()
    release = get_release(db, drawing_id)
    return PlanReleaseOut(
        drawing_id=drawing_id,
        released=release is not None,
        released_by=release.released_by if release else None,
        released_at=release.released_at if release else None,
        flags_cleared=drawing_flags_cleared(db, drawing_id),
        export_ready=drawing_export_ready(db, drawing_id),
    )


@router.get("/{drawing_id}/export.xlsx")
def export_xlsx(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> Response:
    drawing = _load_drawing(db, drawing_id)
    _require_export_ready(db, drawing_id)
    items = load_plan_items(db, drawing_id)
    payload = build_workbook(drawing, items)
    filename = f"ICP_{drawing.part_number or drawing_id}_rev{drawing.drawing_rev or 'X'}.xlsx"
    return Response(
        content=payload,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{drawing_id}/export.pdf")
def export_pdf(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> Response:
    drawing = _load_drawing(db, drawing_id)
    _require_export_ready(db, drawing_id)
    items = load_plan_items(db, drawing_id)
    payload = build_pdf(drawing, items)
    filename = f"ICP_{drawing.part_number or drawing_id}_rev{drawing.drawing_rev or 'X'}.pdf"
    return Response(
        content=payload,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
