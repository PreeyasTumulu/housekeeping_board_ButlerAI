def cleaning_tasks(room):
    return [t for t in room["tasks"] if t["kind"] == "cleaning"]


def test_checkout_makes_room_dirty_with_one_cleaning_task(client):
    room = client.post("/api/rooms/101/checkout").json()

    assert room["status"] == "dirty"
    assert len(cleaning_tasks(room)) == 1

    # A second checkout is refused and doesn't add another task.
    again = client.post("/api/rooms/101/checkout")
    assert again.status_code == 409
    assert len(cleaning_tasks(client.get("/api/rooms/101").json())) == 1


def test_assign_and_complete_cleaning_makes_room_ready(client):
    room = client.post("/api/rooms/101/checkout").json()
    task_id = cleaning_tasks(room)[0]["id"]
    ravi = next(s for s in client.get("/api/staff").json() if s["name"] == "Ravi")

    assigned = client.patch(f"/api/tasks/{task_id}", json={"assignee_id": ravi["id"]}).json()
    assert assigned["assignee"]["name"] == "Ravi"

    room = client.post(f"/api/tasks/{task_id}/complete").json()
    assert room["status"] == "ready"
    assert cleaning_tasks(room) == []


def test_checkout_ends_the_stay_for_guest_requests_and_notes(client):
    # Seeded room 104 has a guest task ("extra towels") and a note ("skip cleaning").
    room = client.post("/api/rooms/104/checkout").json()

    assert [t["kind"] for t in room["tasks"]] == ["cleaning"]
    assert room["notes"] == []


def test_invalid_actions_return_clear_errors(client):
    response = client.post("/api/rooms/101/checkin")
    assert response.status_code == 409
    assert response.json() == {"error": {
        "code": "invalid_transition",
        "message": "Room 101 is occupied. Only ready rooms can be checked in.",
    }}

    missing = client.post("/api/rooms/999/checkout")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "room_not_found"

    bad_body = client.patch("/api/tasks/1", json={})
    assert bad_body.status_code == 422
    assert bad_body.json()["error"]["code"] == "validation_error"


def test_board_lists_arrivals_first(client):
    rooms = client.get("/api/rooms").json()

    assert len(rooms) == 10
    arriving = [r["number"] for r in rooms if r["arriving_today"]]
    assert [r["number"] for r in rooms[: len(arriving)]] == arriving
