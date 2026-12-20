from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.models import User
from app.schemas import ViewInterpretIn, ViewInterpretOut
from app.services.view_llm import interpret_view

router = APIRouter(prefix="/api/views", tags=["views"])


@router.post("/interpret", response_model=ViewInterpretOut)
def interpret_plain_english(
    payload: ViewInterpretIn,
    _user: User = Depends(get_current_user),
) -> ViewInterpretOut:
    parsed = interpret_view(payload.query)
    return ViewInterpretOut.model_validate(parsed.model_dump())
