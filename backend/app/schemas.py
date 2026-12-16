"""Request and response shapes for the API, and the functions that build them."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlmodel import Session, select

from app import config
from app.models import (
    EventType,
    GuestRequest,
    Note,
    RequestStatus,
    Room,
    RoomStatus,
    Staff,
    Task,
    TaskKind,
    TaskStatus,
)
from app.services.guest_requests import review_reason

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


# ---------- responses ----------

class StaffOut(BaseModel):
    id: int
    name: str


class CleaningTaskOut(BaseModel):
    id: int
    assignee: StaffOut | None


class RoomSummary(BaseModel):
    number: str
    status: RoomStatus
    arriving_today: bool
    cleaning_task: CleaningTaskOut | None
    open_task_count: int
    note_count: int


class TaskOut(BaseModel):
    id: int
    kind: TaskKind
    description: str
    status: TaskStatus
    assignee: StaffOut | None
    created_at: datetime


class NoteOut(BaseModel):
    id: int
    text: str
    created_at: datetime


class RoomDetail(BaseModel):
    number: str
    status: RoomStatus
    arriving_today: bool
    tasks: list[TaskOut]
    notes: list[NoteOut]


class GuestRequestOut(BaseModel):
    id: int
    room_number: str
    text: str
    status: RequestStatus
    review_reason: str | None
    created_at: datetime
    tasks: list[TaskOut]
    notes: list[NoteOut]


class EventResultOut(BaseModel):
    event_id: str | None
    result: Literal["applied", "duplicate", "stale", "rejected"]
    message: str | None = None


# ---------- requests ----------

class AssignIn(BaseModel):
    assignee_id: int | None  # required key; null unassigns


class GuestRequestIn(BaseModel):
    room_number: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    text: Annotated[str, StringConstraints(
        strip_whitespace=True, min_length=1, max_length=config.GUEST_REQUEST_MAX_CHARS)]


class ItemIn(BaseModel):
    kind: Literal["task", "note"]
    text: ShortText


class ResolveIn(BaseModel):
    items: list[ItemIn] = Field(min_length=1, max_length=5)


class BookingEventIn(BaseModel):
    event_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    type: EventType
    room: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    occurred_at: datetime

    @field_validator("occurred_at")
    @classmethod
    def assume_utc(cls, value: datetime) -> datetime:
        return value if value.tzinfo else value.replace(tzinfo=UTC)


# ---------- builders ----------

def _staff_by_id(session: Session) -> dict[int, StaffOut]:
    return {s.id: StaffOut(id=s.id, name=s.name) for s in session.exec(select(Staff))}


def _task_out(task: Task, staff: dict[int, StaffOut]) -> TaskOut:
    return TaskOut(id=task.id, kind=task.kind, description=task.description, status=task.status,
                   assignee=staff.get(task.assignee_id), created_at=task.created_at)


def _note_out(note: Note) -> NoteOut:
    return NoteOut(id=note.id, text=note.text, created_at=note.created_at)


def _open_tasks(session: Session, room_number: str | None = None) -> list[Task]:
    query = select(Task).where(Task.status == TaskStatus.open)
    if room_number:
        query = query.where(Task.room_number == room_number)
    return list(session.exec(query.order_by(Task.created_at)))


def _active_notes(session: Session, room_number: str | None = None) -> list[Note]:
    query = select(Note).where(~Note.archived)
    if room_number:
        query = query.where(Note.room_number == room_number)
    return list(session.exec(query.order_by(Note.created_at)))


def room_summaries(session: Session) -> list[RoomSummary]:
    staff = _staff_by_id(session)
    tasks = _open_tasks(session)
    notes = _active_notes(session)
    rooms = session.exec(select(Room)).all()
    summaries = []
    for room in sorted(rooms, key=lambda r: (not r.arriving_today, r.number)):
        room_tasks = [t for t in tasks if t.room_number == room.number]
        cleaning = next((t for t in room_tasks if t.kind == TaskKind.cleaning), None)
        summaries.append(RoomSummary(
            number=room.number,
            status=room.status,
            arriving_today=room.arriving_today,
            cleaning_task=CleaningTaskOut(id=cleaning.id, assignee=staff.get(cleaning.assignee_id))
            if cleaning else None,
            open_task_count=len(room_tasks),
            note_count=sum(1 for n in notes if n.room_number == room.number),
        ))
    return summaries


def room_detail(session: Session, room: Room) -> RoomDetail:
    staff = _staff_by_id(session)
    return RoomDetail(
        number=room.number,
        status=room.status,
        arriving_today=room.arriving_today,
        tasks=[_task_out(t, staff) for t in _open_tasks(session, room.number)],
        notes=[_note_out(n) for n in _active_notes(session, room.number)],
    )


def task_out(session: Session, task: Task) -> TaskOut:
    return _task_out(task, _staff_by_id(session))


def guest_request_out(session: Session, request: GuestRequest) -> GuestRequestOut:
    staff = _staff_by_id(session)
    tasks = session.exec(select(Task).where(Task.guest_request_id == request.id)).all()
    notes = session.exec(select(Note).where(Note.guest_request_id == request.id)).all()
    return GuestRequestOut(
        id=request.id,
        room_number=request.room_number,
        text=request.text,
        status=request.status,
        review_reason=review_reason(request),
        created_at=request.created_at,
        tasks=[_task_out(t, staff) for t in tasks],
        notes=[_note_out(n) for n in notes],
    )
