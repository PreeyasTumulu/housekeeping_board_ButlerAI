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
