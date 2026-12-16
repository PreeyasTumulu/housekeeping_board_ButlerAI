from typing import Literal

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session

from app.db import get_session
from app.schemas import GuestRequestIn, GuestRequestOut, ResolveIn, guest_request_out
from app.services import guest_requests
from app.services.llm import Item, extract_request

router = APIRouter(prefix="/guest-requests", tags=["guest requests"])


def get_extractor():
    """Overridden in tests with a fake, so tests never call a real LLM."""
    return extract_request


def client_ip(request: Request) -> str:
    # Vercel sets x-real-ip / x-forwarded-for to the visitor's address.
    forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("", response_model=GuestRequestOut, status_code=201)
def create(
    body: GuestRequestIn,
    request: Request,
    session: Session = Depends(get_session),
    extract=Depends(get_extractor),
):
    """Saved first, then turned into tasks/notes. 201 even if it went to review."""
    created = guest_requests.create_request(
        session, room_number=body.room_number, text=body.text,
        client_ip=client_ip(request), extract=extract,
    )
    return guest_request_out(session, created)


@router.get("", response_model=list[GuestRequestOut])
def list_requests(status: Literal["needs_review"] = "needs_review",
                  session: Session = Depends(get_session)):
    """The review inbox, oldest first."""
    return [guest_request_out(session, r) for r in guest_requests.review_inbox(session)]


@router.post("/{request_id}/resolve", response_model=GuestRequestOut)
def resolve(request_id: int, body: ResolveIn, session: Session = Depends(get_session)):
    items = [Item(kind=i.kind, text=i.text) for i in body.items]
    return guest_request_out(session, guest_requests.resolve(session, request_id, items))


@router.post("/{request_id}/dismiss", response_model=GuestRequestOut)
def dismiss(request_id: int, session: Session = Depends(get_session)):
    return guest_request_out(session, guest_requests.dismiss(session, request_id))
