from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import SessionLocal, init_db
from app.models import Gage
from app.routers import auth, control_plans, drawings, gages, meta, review
from app.seed import merge_missing_seed_gages, seed_gages_if_empty, seed_users_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        if db.query(Gage).count() == 0:
            seed_gages_if_empty(db)
        else:
            merge_missing_seed_gages(db)
        seed_users_if_empty(db)
    finally:
        db.close()
    yield


settings = get_settings()
app = FastAPI(
    title="QA-101 Drawing to Inspection Control Plan",
    description="Extract drawing characteristics, match shop gages, run shop rules, and export an inspection control plan.",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(meta.router)
app.include_router(auth.router)
app.include_router(drawings.router)
app.include_router(gages.router)
app.include_router(review.router)
app.include_router(control_plans.router)
