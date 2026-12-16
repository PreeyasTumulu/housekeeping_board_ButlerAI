from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.db import get_session
from app.models import Staff
from app.schemas import StaffOut

router = APIRouter(prefix="/staff", tags=["staff"])


@router.get("", response_model=list[StaffOut])
def list_staff(session: Session = Depends(get_session)):
    return session.exec(select(Staff).order_by(Staff.name)).all()
