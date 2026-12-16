from fastapi import APIRouter, Depends, Response
from sqlmodel import Session

from app.db import get_session
from app.seed import reset

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/reset", status_code=204)
def reset_demo(session: Session = Depends(get_session)):
    """Restore the seed data. The demo link is public, so anyone may have changed it."""
    reset(session)
    return Response(status_code=204)
