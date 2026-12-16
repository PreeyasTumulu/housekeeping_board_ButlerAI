from datetime import UTC, datetime
from enum import Enum

from sqlalchemy import DateTime, Index, text
from sqlalchemy.types import TypeDecorator
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class UTCDateTime(TypeDecorator):
    """Stores UTC without a zone and always hands back timezone-aware UTC.

    SQLite drops time zones, so comparing times would otherwise break locally.
    """

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return value.replace(tzinfo=UTC) if value is not None else None


class RoomStatus(str, Enum):
    occupied = "occupied"
    dirty = "dirty"
    ready = "ready"


class TaskKind(str, Enum):
    cleaning = "cleaning"
    guest_request = "guest_request"


class TaskStatus(str, Enum):
    open = "open"
    done = "done"
    cancelled = "cancelled"


class RequestStatus(str, Enum):
    pending = "pending"
    processed = "processed"
    needs_review = "needs_review"
    resolved = "resolved"
    dismissed = "dismissed"


class EventType(str, Enum):
    checkin = "checkin"
    checkout = "checkout"


class EventOutcome(str, Enum):
    applied = "applied"
    stale = "stale"


class Staff(SQLModel, table=True):
    __tablename__ = "staff"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(unique=True)


class Room(SQLModel, table=True):
    __tablename__ = "rooms"

    number: str = Field(primary_key=True)
    status: RoomStatus
    arriving_today: bool = False
    # occurred_at of the newest booking event applied; older events are ignored.
    last_booking_event_at: datetime | None = Field(default=None, sa_type=UTCDateTime)


class GuestRequest(SQLModel, table=True):
    __tablename__ = "guest_requests"

    id: int | None = Field(default=None, primary_key=True)
    room_number: str = Field(foreign_key="rooms.number", index=True)
    text: str
    status: RequestStatus = RequestStatus.pending
    review_reason: str | None = None
    client_ip_hash: str = Field(index=True)
    created_at: datetime = Field(default_factory=utcnow, sa_type=UTCDateTime)
    handled_at: datetime | None = Field(default=None, sa_type=UTCDateTime)


class Task(SQLModel, table=True):
    __tablename__ = "tasks"
    __table_args__ = (
        # The database itself guarantees one open cleaning task per room,
        # so a repeated checkout can never create a second one.
        Index(
            "one_open_cleaning_task_per_room",
            "room_number",
            unique=True,
            sqlite_where=text("kind = 'cleaning' AND status = 'open'"),
            postgresql_where=text("kind = 'cleaning' AND status = 'open'"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    room_number: str = Field(foreign_key="rooms.number", index=True)
    kind: TaskKind
    description: str
    status: TaskStatus = TaskStatus.open
    assignee_id: int | None = Field(default=None, foreign_key="staff.id")
    guest_request_id: int | None = Field(default=None, foreign_key="guest_requests.id")
    created_at: datetime = Field(default_factory=utcnow, sa_type=UTCDateTime)
    completed_at: datetime | None = Field(default=None, sa_type=UTCDateTime)


class Note(SQLModel, table=True):
    __tablename__ = "notes"

    id: int | None = Field(default=None, primary_key=True)
    room_number: str = Field(foreign_key="rooms.number", index=True)
    text: str
    guest_request_id: int | None = Field(default=None, foreign_key="guest_requests.id")
    # Notes belong to a stay; checkout archives them.
    archived: bool = False
    created_at: datetime = Field(default_factory=utcnow, sa_type=UTCDateTime)


class BookingEvent(SQLModel, table=True):
    __tablename__ = "booking_events"

    event_id: str = Field(primary_key=True)
    type: EventType
    room_number: str = Field(foreign_key="rooms.number", index=True)
    occurred_at: datetime = Field(sa_type=UTCDateTime)
    received_at: datetime = Field(default_factory=utcnow, sa_type=UTCDateTime)
    outcome: EventOutcome
