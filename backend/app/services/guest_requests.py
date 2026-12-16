"""Guest requests: save the text, let the LLM extract tasks/notes, or hand it to staff.

The guest's words are stored before the LLM is called, and anything the LLM
can't handle cleanly goes to review, so a request is never lost or invented.
"""

import hashlib
import hmac
import logging
from collections.abc import Callable
from datetime import timedelta

from sqlalchemy import and_, func, or_
from sqlmodel import Session, select

from app import config
from app.errors import AppError, not_found
from app.models import (
    GuestRequest,
    Note,
    RequestStatus,
    RoomStatus,
    Task,
    TaskKind,
    utcnow,
)
from app.services.llm import ExtractionResult, Item
from app.services.rooms import get_room

log = logging.getLogger(__name__)

Extractor = Callable[[str], ExtractionResult]

AI_UNAVAILABLE = "AI unavailable"
UNCLEAR = "Request unclear"


def _is_stuck(request: GuestRequest) -> bool:
    age = utcnow() - request.created_at
    return request.status == RequestStatus.pending and age.total_seconds() > config.PENDING_REVIEW_AFTER_SECONDS


def get_request(session: Session, request_id: int) -> GuestRequest:
    request = session.get(GuestRequest, request_id)
    if request is None:
        raise not_found("guest_request", request_id)
    return request


def hash_ip(client_ip: str) -> str:
    """A keyed hash that changes daily: enough for a one-minute rate limit, and a
    database copy alone can't be turned back into IP addresses."""
    key = f"{config.IP_HASH_SECRET}:{utcnow().date()}".encode()
    return hmac.new(key, client_ip.encode(), hashlib.sha256).hexdigest()


def _check_rate_limit(session: Session, ip_hash: str) -> None:
    since = utcnow() - timedelta(minutes=1)
    recent = session.exec(
        select(func.count()).select_from(GuestRequest).where(
            GuestRequest.client_ip_hash == ip_hash, GuestRequest.created_at > since
        )
    ).one()
    if recent >= config.GUEST_REQUESTS_PER_MINUTE:
        raise AppError(429, "rate_limited", "Too many requests. Please wait a minute and try again.")


def _add_items(session: Session, request: GuestRequest, items: list[Item]) -> None:
    for item in items:
        if item.kind == "task":
            session.add(Task(room_number=request.room_number, kind=TaskKind.guest_request,
                             description=item.text, guest_request_id=request.id))
        else:
            session.add(Note(room_number=request.room_number, text=item.text,
                             guest_request_id=request.id))


def create_request(
    session: Session, *, room_number: str, text: str, client_ip: str, extract: Extractor
) -> GuestRequest:
    room = get_room(session, room_number)
    if room.status != RoomStatus.occupied:
        raise AppError(409, "room_not_occupied", f"Room {room_number} has no guest right now.")
    ip_hash = hash_ip(client_ip)
    _check_rate_limit(session, ip_hash)

    # Saved first: from here on the guest's words can't be lost.
    request = GuestRequest(room_number=room_number, text=text, client_ip_hash=ip_hash)
    session.add(request)
    session.commit()
    session.refresh(request)

    try:
        result = extract(text)
    except Exception as exc:
        log.warning("Guest request %s sent to review: %s", request.id, exc)
        result = None

    if result is None:
        request.status = RequestStatus.needs_review
        request.review_reason = AI_UNAVAILABLE
    elif result.needs_review or not result.items:
        # Nothing from an unclear request goes on the board; a person decides.
        request.status = RequestStatus.needs_review
        request.review_reason = (result.reason or UNCLEAR)[:200]
    else:
        _add_items(session, request, result.items)
        request.status = RequestStatus.processed
        request.handled_at = utcnow()
    session.commit()
    session.refresh(request)
    return request


def review_inbox(session: Session) -> list[GuestRequest]:
    stuck_before = utcnow() - timedelta(seconds=config.PENDING_REVIEW_AFTER_SECONDS)
    return list(session.exec(
        select(GuestRequest)
        .where(or_(
            GuestRequest.status == RequestStatus.needs_review,
            and_(GuestRequest.status == RequestStatus.pending, GuestRequest.created_at < stuck_before),
        ))
        .order_by(GuestRequest.created_at)
    ))


def _require_reviewable(request: GuestRequest) -> None:
    if request.status != RequestStatus.needs_review and not _is_stuck(request):
        raise AppError(409, "request_already_handled",
                       f"Guest request {request.id} is {request.status.value}, not waiting for review.")


def resolve(session: Session, request_id: int, items: list[Item]) -> GuestRequest:
    request = get_request(session, request_id)
    _require_reviewable(request)
    _add_items(session, request, items)
    request.status = RequestStatus.resolved
    request.handled_at = utcnow()
    session.commit()
    session.refresh(request)
    return request


def dismiss(session: Session, request_id: int) -> GuestRequest:
    request = get_request(session, request_id)
    _require_reviewable(request)
    request.status = RequestStatus.dismissed
    request.handled_at = utcnow()
    session.commit()
    session.refresh(request)
    return request


def review_reason(request: GuestRequest) -> str | None:
    if _is_stuck(request):
        return AI_UNAVAILABLE
    return request.review_reason
