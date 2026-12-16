from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.db import get_session
from app.schemas import AssignIn, RoomDetail, TaskOut, room_detail, task_out
from app.services import rooms

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.patch("/{task_id}", response_model=TaskOut)
def assign(task_id: int, body: AssignIn, session: Session = Depends(get_session)):
    """Assign a cleaner, or unassign with null."""
    return task_out(session, rooms.assign_task(session, task_id, body.assignee_id))


@router.post("/{task_id}/complete", response_model=RoomDetail)
def complete(task_id: int, session: Session = Depends(get_session)):
    """Completing a room's cleaning task makes the room ready."""
    return room_detail(session, rooms.complete_task(session, task_id))
