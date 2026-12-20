from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import get_settings
from app.db import get_db
from app.models import Gage, User
from app.schemas import HealthOut, RuleCatalogItem
from app.services.rules_engine import catalog


router = APIRouter(tags=["meta"])


@router.get("/api/health", response_model=HealthOut)
def health(db: Session = Depends(get_db)) -> HealthOut:
    settings = get_settings()
    gage_count = db.query(Gage).count()
    db_kind = "postgres" if settings.database_url.startswith("postgres") else "sqlite"
    return HealthOut(
        status="ok",
        vision_mode=settings.vision_mode,
        live_vision_available=settings.live_vision_available,
        database=db_kind,
        gage_count=gage_count,
    )


@router.get("/api/rules", response_model=list[RuleCatalogItem])
def list_rules(_user: User = Depends(get_current_user)) -> list[RuleCatalogItem]:
    return catalog()

