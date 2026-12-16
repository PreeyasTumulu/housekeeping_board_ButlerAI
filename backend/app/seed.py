"""Demo data: 4 cleaners and 10 rooms, used on first start and by "Reset demo"."""

import hashlib

from sqlalchemy import delete, text
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models import (
    BookingEvent,
    GuestRequest,
    Note,
    RequestStatus,
    Room,
    RoomStatus,
    Staff,
    Task,
    TaskKind,
)

STAFF = ["Ana", "Ravi", "Mei", "Joseph"]

# (number, status, arriving_today)
ROOMS = [
    ("101", RoomStatus.occupied, False),
    ("102", RoomStatus.occupied, False),
    ("103", RoomStatus.dirty, True),
    ("104", RoomStatus.occupied, False),
    ("105", RoomStatus.ready, True),
    ("201", RoomStatus.occupied, False),
    ("202", RoomStatus.dirty, False),
    ("203", RoomStatus.occupied, False),
    ("204", RoomStatus.ready, True),
    ("205", RoomStatus.ready, False),
]

CLEANING_DESCRIPTION = "Clean room after checkout"


def seed(session: Session) -> None:
    staff = [Staff(name=name) for name in STAFF]
    session.add_all(staff)
    session.add_all(
        Room(number=number, status=status, arriving_today=arriving)
        for number, status, arriving in ROOMS
    )
    session.flush()

    ana = staff[0]
    session.add(Task(room_number="103", kind=TaskKind.cleaning,
                     description=CLEANING_DESCRIPTION, assignee_id=ana.id))
    session.add(Task(room_number="202", kind=TaskKind.cleaning,
                     description=CLEANING_DESCRIPTION))

    # One handled guest request, so the board shows what the AI feature produces.
    request = GuestRequest(
        room_number="104",
        text="Can I have extra towels, and please skip cleaning today.",
        status=RequestStatus.processed,
        client_ip_hash=hashlib.sha256(b"seed").hexdigest(),
    )
    session.add(request)
    session.flush()
    session.add(Task(room_number="104", kind=TaskKind.guest_request,
                     description="Bring extra towels", guest_request_id=request.id))
    session.add(Note(room_number="104", text="Guest asked to skip cleaning today",
                     guest_request_id=request.id))
    session.commit()


def seed_if_empty(session: Session) -> None:
    if session.exec(select(Room)).first():
        return
    try:
        seed(session)
    except IntegrityError:
        # Another instance seeded at the same moment.
        session.rollback()


def reset(session: Session) -> None:
    """Delete and re-seed in one transaction, so nobody sees an empty board."""
    if session.get_bind().dialect.name == "postgresql":
        # Two resets at once would both insert the seed rows; the second waits here instead.
        # (SQLite already lets only one writer in at a time.)
        session.execute(text("SELECT pg_advisory_xact_lock(4242)"))
    for table in (Task, Note, BookingEvent, GuestRequest, Room, Staff):
        session.exec(delete(table))
    seed(session)  # commits
