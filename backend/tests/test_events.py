from pathlib import Path

SAMPLE = Path(__file__).parent / "fixtures" / "events.jsonl"


def test_sample_events_from_the_brief(client):
    """The brief's file: a repeated event and a late one. 101 dirty with one task, 102 occupied."""
    response = client.post(
        "/api/events",
        content=SAMPLE.read_bytes(),
        headers={"Content-Type": "application/x-ndjson"},
    )

    assert [r["result"] for r in response.json()] == ["applied", "duplicate", "applied", "stale"]

    room_101 = client.get("/api/rooms/101").json()
    assert room_101["status"] == "dirty"
    assert len([t for t in room_101["tasks"] if t["kind"] == "cleaning"]) == 1

    assert client.get("/api/rooms/102").json()["status"] == "occupied"


def test_bad_event_is_rejected_without_failing_the_batch(client):
    response = client.post("/api/events", json=[
        {"event_id": "x1", "type": "checkout", "room": "999", "occurred_at": "2027-01-10T10:00:00Z"},
        {"event_id": "x2", "type": "explode", "room": "101", "occurred_at": "2027-01-10T10:00:00Z"},
        {"event_id": "x3", "type": "checkout", "room": "201", "occurred_at": "2027-01-10T10:00:00Z"},
    ])

    assert [r["result"] for r in response.json()] == ["rejected", "rejected", "applied"]
    assert client.get("/api/rooms/201").json()["status"] == "dirty"


def test_bad_json_line_is_rejected_without_failing_the_batch(client):
    lines = [
        '{"event_id": "j1", "type": "checkout", "room": "101", "occurred_at": "2027-01-10T10:00:00Z"}',
        '{"event_id": "j2", "type": "checko',
        '{"event_id": "j3", "type": "checkout", "room": "201", "occurred_at": "2027-01-10T10:00:00Z"}',
    ]
    response = client.post("/api/events", content="\n".join(lines),
                           headers={"Content-Type": "application/x-ndjson"})

    results = response.json()
    assert [r["result"] for r in results] == ["applied", "rejected", "applied"]
    assert results[1]["message"].startswith("Line 2 is not valid JSON")


def test_event_that_loses_a_race_is_retried_not_called_duplicate(engine, monkeypatch):
    """A different checkout committing at the same moment makes the first try fail."""
    from datetime import UTC, datetime

    from sqlalchemy.exc import IntegrityError
    from sqlmodel import Session

    from app.models import BookingEvent, EventType
    from app.services import rooms

    real_apply, calls = rooms._apply, []

    def racing_apply(session, **kwargs):
        calls.append(1)
        if len(calls) == 1:
            raise IntegrityError("insert", {}, Exception("one_open_cleaning_task_per_room"))
        return real_apply(session, **kwargs)

    monkeypatch.setattr(rooms, "_apply", racing_apply)
    with Session(engine) as session:
        result = rooms.apply_booking_event(
            session, event_id="race-1", type=EventType.checkout, room_number="101",
            occurred_at=datetime(2027, 1, 10, tzinfo=UTC))
        assert result == "applied"
        assert session.get(BookingEvent, "race-1") is not None


def test_reset_restores_the_seed_in_one_go(client):
    client.post("/api/rooms/101/checkout")
    assert client.post("/api/demo/reset").status_code == 204
    assert client.post("/api/demo/reset").status_code == 204

    rooms = client.get("/api/rooms").json()
    assert len(rooms) == 10
    assert next(r for r in rooms if r["number"] == "101")["status"] == "occupied"
    assert [s["name"] for s in client.get("/api/staff").json()] == ["Ana", "Joseph", "Mei", "Ravi"]
