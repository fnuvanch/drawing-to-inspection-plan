from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_admin
from app.db import get_db
from app.models import Gage, User
from app.schemas import GageImportResult, GageOut
from app.seed import seed_gages
from app.services.gage_csv import import_gages, parse_gage_csv


router = APIRouter(prefix="/api/gages", tags=["gages"])


@router.get("", response_model=list[GageOut])
def list_gages(
    gage_type: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[GageOut]:
    query = db.query(Gage)
    if gage_type:
        query = query.filter(Gage.gage_type == gage_type)
    if status:
        query = query.filter(Gage.status == status)
    gages = query.order_by(Gage.gage_type, Gage.gage_id).all()
    return [GageOut.model_validate(gage) for gage in gages]


@router.post("/import", response_model=GageImportResult)
async def import_gage_csv(
    file: UploadFile = File(...),
    replace: bool = Query(default=False),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> GageImportResult:
    raw = await file.read()
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8.") from exc
    rows, errors = parse_gage_csv(content)
    if errors:
        raise HTTPException(status_code=400, detail="CSV validation failed: " + " ".join(errors))
    imported, updated = import_gages(db, rows, replace=replace)
    return GageImportResult(
        imported=imported,
        updated=updated,
        replaced=replace,
        gage_count=db.query(Gage).count(),
        errors=[],
    )


@router.post("/reseed", response_model=GageImportResult)
def reseed_gages(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> GageImportResult:
    count = seed_gages(db, replace=True)
    return GageImportResult(imported=count, updated=0, replaced=True, gage_count=count, errors=[])
