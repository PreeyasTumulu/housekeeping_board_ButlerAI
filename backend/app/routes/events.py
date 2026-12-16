import json

from fastapi import APIRouter, Depends, Request
from pydantic import ValidationError
from sqlmodel import Session

from app.db import get_session
from app.errors import AppError
from app.schemas import BookingEventIn, EventResultOut
from app.services.rooms import apply_booking_event

router = APIRouter(prefix="/events", tags=["booking events"])

BAD_BODY = "Send a JSON array of events, or JSON Lines with Content-Type: application/x-ndjson."


def _parse(raw: bytes, content_type: str) -> list:
    text = raw.decode("utf-8")
    if "ndjson" in content_type or "jsonl" in content_type:
        return [json.loads(line) for line in text.splitlines() if line.strip()]
    data = json.loads(text)
    return data if isinstance(data, list) else [data]


def _event_id(item: object) -> str | None:
    return str(item["event_id"]) if isinstance(item, dict) and "event_id" in item else None


@router.post("", response_model=list[EventResultOut])
async def receive_events(request: Request, session: Session = Depends(get_session)):
    """Booking updates that may repeat or arrive late. One bad event doesn't fail the batch."""
    try:
        items = _parse(await request.body(), request.headers.get("content-type", ""))
    except (ValueError, UnicodeDecodeError):
        raise AppError(422, "validation_error", BAD_BODY)

    results = []
    for item in items:
        try:
            event = BookingEventIn.model_validate(item)
            outcome = apply_booking_event(
                session, event_id=event.event_id, type=event.type,
                room_number=event.room, occurred_at=event.occurred_at,
            )
            results.append(EventResultOut(event_id=event.event_id, result=outcome))
        except ValidationError as exc:
            message = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())
            results.append(EventResultOut(event_id=_event_id(item), result="rejected", message=message))
        except AppError as exc:
            results.append(EventResultOut(event_id=_event_id(item), result="rejected", message=exc.message))
    return results
