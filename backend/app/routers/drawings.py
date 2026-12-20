from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, selectinload

from app.auth import get_current_user, require_quality_engineer
from app.config import get_settings
from app.db import get_db
from app.models import Drawing, User
from app.schemas import DrawingDetailOut, DrawingOut, ProcessResultOut
from app.serializers import serialize_control_plan, serialize_drawing, serialize_drawing_detail
from app.services.control_plan import extract_if_needed, rebuild_plan
from app.services.previews import ensure_previews, preview_file
from app.services.vision import file_sha256


router = APIRouter(prefix="/api/drawings", tags=["drawings"])

ALLOWED_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "application/octet-stream",
}
ALLOWED_SUFFIXES = {".pdf", ".png", ".jpg", ".jpeg"}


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


@router.post("/upload", response_model=DrawingOut)
async def upload_drawing(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _user: User = Depends(require_quality_engineer),
) -> DrawingOut:
    settings = get_settings()
    original = file.filename or "drawing.bin"
    suffix = Path(original).suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(status_code=400, detail="Upload a PDF or PNG engineering drawing.")
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid4().hex}{suffix}"
    stored_path = settings.upload_dir / stored_name
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    stored_path.write_bytes(content)
    digest = file_sha256(stored_path)
    drawing = Drawing(
        filename=stored_name,
        original_filename=original,
        content_type=file.content_type or "application/octet-stream",
        file_hash=digest,
        stored_path=str(stored_path),
        status="uploaded",
    )
    db.add(drawing)
    db.commit()
    db.refresh(drawing)
    try:
        ensure_previews(drawing)
        db.commit()
    except Exception as exc:  # noqa: BLE001 — upload should still succeed if raster fails
        drawing.vision_fallback_reason = f"Preview rasterization failed: {exc}"
        db.commit()
    drawing = _load_drawing(db, drawing.id)
    return serialize_drawing(db, drawing)


@router.get("", response_model=list[DrawingOut])
def list_drawings(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[DrawingOut]:
    drawings = (
        db.query(Drawing)
        .options(selectinload(Drawing.features), selectinload(Drawing.plan_items))
        .order_by(Drawing.id.desc())
        .all()
    )
    return [serialize_drawing(db, drawing) for drawing in drawings]


@router.get("/{drawing_id}", response_model=DrawingDetailOut)
def get_drawing(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> DrawingDetailOut:
    drawing = _load_drawing(db, drawing_id)
    try:
        ensure_previews(drawing)
        db.commit()
        drawing = _load_drawing(db, drawing_id)
    except Exception:
        pass
    return serialize_drawing_detail(db, drawing)


@router.get("/{drawing_id}/previews/{page}")
def get_preview(
    drawing_id: int,
    page: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> FileResponse:
    drawing = _load_drawing(db, drawing_id)
    try:
        path = preview_file(drawing, page)
        db.commit()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Could not rasterize drawing: {exc}") from exc
    return FileResponse(path, media_type="image/png", filename=f"drawing_{drawing_id}_sheet_{page}.png")


@router.get("/{drawing_id}/extraction")
def get_extraction(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    drawing = _load_drawing(db, drawing_id)
    if not drawing.extraction_json:
        extract_if_needed(db, drawing)
        db.commit()
        drawing = _load_drawing(db, drawing_id)
    return drawing.extraction_json or {}


@router.post("/{drawing_id}/process", response_model=ProcessResultOut)
def process_drawing(
    drawing_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(require_quality_engineer),
) -> ProcessResultOut:
    drawing = _load_drawing(db, drawing_id)
    rebuild_plan(db, drawing, reextract=True)
    db.commit()
    drawing = _load_drawing(db, drawing_id)
    return ProcessResultOut(
        drawing=serialize_drawing_detail(db, drawing),
        plan=serialize_control_plan(db, drawing),
    )
