"""Room lifecycle: occupied --checkout--> dirty --cleaning done--> ready --checkin--> occupied."""

from datetime import datetime
from typing import Literal
from uuid import uuid4

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.errors import AppError, not_found
from app.models import (
    BookingEvent,
    EventOutcome,
    EventType,
    Note,
    Room,
    RoomStatus,
    Staff,
    Task,
    TaskKind,
    TaskStatus,
    utcnow,
)
from app.seed import CLEANING_DESCRIPTION

EventResult = Literal["applied", "duplicate", "stale"]


def get_room(session: Session, number: str) -> Room:
    room = session.get(Room, number)
    if room is None:
        raise not_found("room", number)
    return room


def get_task(session: Session, task_id: int) -> Task:
    task = session.get(Task, task_id)
    if task is None:
        raise not_found("task", task_id)
    return task


def apply_booking_event(
    session: Session, *, event_id: str, type: EventType, room_number: str, occurred_at: datetime
) -> EventResult:
    """The single path for every checkin/checkout, from the board or the booking feed.

    Repeats are ignored, and an event older than the newest one already
    applied to the room is recorded but changes nothing.
    """
    kwargs = dict(event_id=event_id, type=type, room_number=room_number, occurred_at=occurred_at)
    try:
        return _apply(session, **kwargs)
    except IntegrityError:
        # Another request changed this room at the same moment: either the same event
        # arriving twice, or a different checkout creating the cleaning task. Look again.
        session.rollback()
        return _apply(session, **kwargs)


def _apply(
    session: Session, *, event_id: str, type: EventType, room_number: str, occurred_at: datetime
) -> EventResult:
    if session.get(BookingEvent, event_id):
        return "duplicate"
    room = get_room(session, room_number)

    stale = room.last_booking_event_at is not None and occurred_at < room.last_booking_event_at
    session.add(BookingEvent(
        event_id=event_id, type=type, room_number=room.number, occurred_at=occurred_at,
        outcome=EventOutcome.stale if stale else EventOutcome.applied,
    ))
    if not stale:
        room.last_booking_event_at = occurred_at
        if type == EventType.checkout:
            _check_out(session, room)
        else:
            _check_in(room)
    session.commit()
    return "stale" if stale else "applied"


def _check_out(session: Session, room: Room) -> None:
    room.status = RoomStatus.dirty
    open_tasks = session.exec(
        select(Task).where(Task.room_number == room.number, Task.status == TaskStatus.open)
    ).all()
    if not any(t.kind == TaskKind.cleaning for t in open_tasks):
        session.add(Task(room_number=room.number, kind=TaskKind.cleaning,
                         description=CLEANING_DESCRIPTION))
    # Guest requests and notes belong to the stay that just ended.
    for task in open_tasks:
        if task.kind == TaskKind.guest_request:
            task.status = TaskStatus.cancelled
    for note in session.exec(select(Note).where(Note.room_number == room.number, ~Note.archived)):
        note.archived = True


def _check_in(room: Room) -> None:
    room.status = RoomStatus.occupied
    room.arriving_today = False


def _staff_action(session: Session, number: str, type: EventType) -> Room:
    room = get_room(session, number)
    now = utcnow()
    # A staff action happens "now". If the feed already holds a later event
    # (e.g. test data dated in the future), don't let this one count as stale.
    if room.last_booking_event_at and room.last_booking_event_at > now:
        now = room.last_booking_event_at
    apply_booking_event(session, event_id=f"ui-{uuid4()}", type=type,
                        room_number=number, occurred_at=now)
    session.refresh(room)
    return room


def check_out(session: Session, number: str) -> Room:
    room = get_room(session, number)
    if room.status != RoomStatus.occupied:
        raise AppError(409, "invalid_transition",
                       f"Room {number} is {room.status.value}, so there is no guest to check out.")
    return _staff_action(session, number, EventType.checkout)


def check_in(session: Session, number: str) -> Room:
    room = get_room(session, number)
    if room.status != RoomStatus.ready:
        raise AppError(409, "invalid_transition",
                       f"Room {number} is {room.status.value}. Only ready rooms can be checked in.")
    return _staff_action(session, number, EventType.checkin)


def _require_open(task: Task) -> None:
    if task.status != TaskStatus.open:
        raise AppError(409, "task_not_open", f"Task {task.id} is already {task.status.value}.")


def assign_task(session: Session, task_id: int, assignee_id: int | None) -> Task:
    task = get_task(session, task_id)
    _require_open(task)
    if assignee_id is not None and session.get(Staff, assignee_id) is None:
        raise not_found("staff", assignee_id)
    task.assignee_id = assignee_id
    session.commit()
    session.refresh(task)
    return task


def complete_task(session: Session, task_id: int) -> Room:
    task = get_task(session, task_id)
    _require_open(task)
    task.status = TaskStatus.done
    task.completed_at = utcnow()
    room = get_room(session, task.room_number)
    # Only a dirty room becomes ready; if a booking event moved it meanwhile, keep that.
    if task.kind == TaskKind.cleaning and room.status == RoomStatus.dirty:
        room.status = RoomStatus.ready
    session.commit()
    session.refresh(room)
    return room
