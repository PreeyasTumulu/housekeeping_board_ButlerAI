# API

Base path `/api`. JSON in and out. FastAPI also serves interactive docs at `/api/docs` (under `/api` so Vercel routes them to the Python function). `GET /api/health` returns `{"ok": true}`.
Names are plural nouns; actions that aren't simple field updates are verbs under the resource (`/rooms/{number}/checkout`), so each button on the board maps to one call.

## Errors

Every error has the same shape:

```json
{ "error": { "code": "invalid_transition", "message": "Room 101 is dirty, so it can't be checked out." } }
```

| HTTP | `code` | When |
|---|---|---|
| 404 | `room_not_found`, `task_not_found`, `staff_not_found`, `guest_request_not_found` | Unknown id |
| 409 | `invalid_transition` | Action doesn't fit the room's status (check out a dirty room, check in an occupied one) |
| 409 | `task_not_open` | Completing or assigning a task that is done or cancelled |
| 409 | `room_not_occupied` | Guest request for a room with no guest |
| 409 | `request_already_handled` | Resolving or dismissing a request that isn't waiting for review |
| 422 | `validation_error` | Bad body; `message` names the field, e.g. "text must be 1–500 characters" |
| 429 | `rate_limited` | Too many guest requests from one IP |

Messages are written for a person and say what to do where possible.

---

## Rooms

### `GET /api/rooms`
Board data. Sorted by: arriving today first, then room number.

```json
[
  {
    "number": "103",
    "status": "dirty",
    "arriving_today": true,
    "cleaning_task": { "id": 7, "assignee": { "id": 1, "name": "Ana" } },
    "open_task_count": 1,
    "note_count": 0
  }
]
```
`cleaning_task` is `null` unless the room has an open cleaning task.

### `GET /api/rooms/{number}`
Room detail for the sheet.

```json
{
  "number": "104",
  "status": "occupied",
  "arriving_today": false,
  "tasks": [
    { "id": 9, "kind": "guest_request", "description": "Bring extra towels",
      "status": "open", "assignee": null, "created_at": "2026-12-16T09:12:00Z" }
  ],
  "notes": [
    { "id": 3, "text": "Guest asked to skip cleaning today", "created_at": "2026-12-16T09:12:00Z" }
  ]
}
```
Only open tasks and non-archived notes are returned.

### `POST /api/rooms/{number}/checkout`
`occupied` → `dirty`, creates the cleaning task. No body. Returns the room detail.
409 `invalid_transition` if the room isn't occupied.

### `POST /api/rooms/{number}/checkin`
`ready` → `occupied`. No body. Returns the room detail.
409 `invalid_transition` if the room isn't ready.

---

## Staff

### `GET /api/staff`
```json
[ { "id": 1, "name": "Ana" }, { "id": 2, "name": "Ravi" } ]
```

---

## Tasks

### `PATCH /api/tasks/{id}`
Assign or unassign.
```json
{ "assignee_id": 2 }      // or null to unassign
```
Returns the task. 404 `staff_not_found`, 409 `task_not_open`.

### `POST /api/tasks/{id}/complete`
Marks the task done. For a cleaning task on a dirty room, the room becomes `ready`. Returns the room detail. 409 `task_not_open`.

---

## Guest requests (AI feature)

### `POST /api/guest-requests`
```json
{ "room_number": "104", "text": "Can I have extra towels, and please skip cleaning today." }
```
The request is saved first, then the AI runs. The response is **201 in every case where the request was saved**, including AI failure, because from the guest's side it was received:

```json
{
  "id": 12,
  "status": "processed",
  "tasks": [ { "id": 9, "description": "Bring extra towels" } ],
  "notes": [ { "id": 3, "text": "Guest asked to skip cleaning today" } ],
  "review_reason": null
}
```
or
```json
{ "id": 13, "status": "needs_review", "tasks": [], "notes": [], "review_reason": "AI unavailable" }
```
Errors: 404 `room_not_found`, 409 `room_not_occupied`, 422 (`text` empty or over 500 chars), 429.

### `GET /api/guest-requests?status=needs_review`
The review inbox, oldest first. Includes `pending` requests older than 2 minutes.
```json
[ { "id": 13, "room_number": "201", "text": "the thing in the bathroom??",
    "status": "needs_review", "review_reason": "Request unclear", "created_at": "..." } ]
```

### `POST /api/guest-requests/{id}/resolve`
Staff write the tasks/notes themselves.
```json
{ "items": [ { "kind": "task", "text": "Check bathroom fixture with guest" } ] }
```
1–5 items, each text 1–120 chars. Status becomes `resolved`. Returns the request. 409 `request_already_handled`.

### `POST /api/guest-requests/{id}/dismiss`
Nothing to do (spam, duplicate). Status becomes `dismissed`. 409 `request_already_handled`.

---

## Booking events (stretch S1)

### `POST /api/events`
Accepts a JSON array, or JSON Lines with `Content-Type: application/x-ndjson` (the sample file can be posted as is).

```json
[ { "event_id": "e1", "type": "checkout", "room": "101", "occurred_at": "2027-01-10T10:00:00Z" } ]
```
Returns one result per event, in order:
```json
[
  { "event_id": "e1", "result": "applied" },
  { "event_id": "e1", "result": "duplicate" },
  { "event_id": "e2", "result": "applied" },
  { "event_id": "e3", "result": "stale" }
]
```
`result` is `applied`, `duplicate`, `stale` or `rejected` (with a `message`, e.g. unknown room). One bad line doesn't fail the batch.

```bash
curl -X POST "$BASE/api/events" -H "Content-Type: application/x-ndjson" --data-binary @events.jsonl
```

---

## Demo

### `POST /api/demo/reset`
Restores the seed data (rooms, staff, sample tasks/notes) and clears requests and events. Returns 204.
