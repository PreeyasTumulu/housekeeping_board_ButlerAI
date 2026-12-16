from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.db import get_session
from app.schemas import RoomDetail, RoomSummary, room_detail, room_summaries
from app.services import rooms

router = APIRouter(prefix="/rooms", tags=["rooms"])


@router.get("", response_model=list[RoomSummary])
def list_rooms(session: Session = Depends(get_session)):
    """Board data, rooms with a guest arriving today first."""
    return room_summaries(session)


@router.get("/{number}", response_model=RoomDetail)
def get_room(number: str, session: Session = Depends(get_session)):
    return room_detail(session, rooms.get_room(session, number))


@router.post("/{number}/checkout", response_model=RoomDetail)
def check_out(number: str, session: Session = Depends(get_session)):
    """Occupied → dirty, and creates the cleaning task."""
    return room_detail(session, rooms.check_out(session, number))


@router.post("/{number}/checkin", response_model=RoomDetail)
def check_in(number: str, session: Session = Depends(get_session)):
    """Ready → occupied."""
    return room_detail(session, rooms.check_in(session, number))
