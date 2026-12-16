# Data model

Six small tables. SQLModel (SQLAlchemy + Pydantic); SQLite locally and in tests, Neon Postgres in production. Times are stored in UTC.

```mermaid
erDiagram
    rooms ||--o{ tasks : has
    rooms ||--o{ notes : has
    rooms ||--o{ guest_requests : receives
    rooms ||--o{ booking_events : receives
    staff ||--o{ tasks : "assigned to"
    guest_requests ||--o{ tasks : creates
    guest_requests ||--o{ notes : creates
```

## Tables

### `rooms`
| Column | Type | Notes |
|---|---|---|
| `number` | text, PK | `"101"`. A string, because room numbers are labels, not quantities |
| `status` | enum `occupied` \| `dirty` \| `ready` | |
| `arriving_today` | bool | Stretch S2. Cleared on check-in |
| `last_booking_event_at` | timestamp, null | `occurred_at` of the newest applied booking event. Used to ignore late events |

### `staff`
| Column | Type | Notes |
|---|---|---|
| `id` | int, PK | |
| `name` | text, unique | Seeded list of cleaners |

### `tasks`
| Column | Type | Notes |
|---|---|---|
| `id` | int, PK | |
| `room_number` | FK → rooms | |
| `kind` | enum `cleaning` \| `guest_request` | |
| `description` | text, ≤ 120 chars | "Clean room after checkout", "Bring extra towels" |
| `status` | enum `open` \| `done` \| `cancelled` | `cancelled` only for guest-request tasks when the guest checks out |
| `assignee_id` | FK → staff, null | |
| `guest_request_id` | FK → guest_requests, null | Where the task came from |
| `created_at`, `completed_at` | timestamp | |

**Rule:** at most one `open` cleaning task per room — a partial unique index on `(room_number) WHERE kind='cleaning' AND status='open'`. Duplicate checkouts can't create a second task even if the code had a bug.

### `notes`
| Column | Type | Notes |
|---|---|---|
| `id` | int, PK | |
| `room_number` | FK → rooms | |
| `text` | text, ≤ 120 chars | "Guest asked to skip cleaning today" |
| `guest_request_id` | FK → guest_requests, null | |
| `archived` | bool | Set on checkout: notes belong to a stay |
| `created_at` | timestamp | |

A **task** is something someone does; a **note** is something staff should know. Two plain tables are easier to read than one table with a type flag and half its columns unused.

### `guest_requests`
| Column | Type | Notes |
|---|---|---|
| `id` | int, PK | |
| `room_number` | FK → rooms | Chosen by the guest, never by the AI |
| `text` | text, ≤ 500 chars | The guest's original words, saved **before** the AI runs |
| `status` | enum `pending` \| `processed` \| `needs_review` \| `resolved` \| `dismissed` | |
| `review_reason` | text, null | Why it needs a person: "AI unavailable", "Request unclear", … |
| `client_ip_hash` | text | SHA-256 of the sender's IP, for the rate limit. Serverless copies share no memory, so the limit is counted here |
| `created_at`, `handled_at` | timestamp | |

A request still `pending` after 2 minutes (for example, the server restarted mid-call) is shown in the review inbox too, so nothing gets stuck.

### `booking_events` (stretch S1)
| Column | Type | Notes |
|---|---|---|
| `event_id` | text, PK | From the sender; UI actions generate a UUID. The PK makes repeats impossible to store twice |
| `type` | enum `checkin` \| `checkout` | |
| `room_number` | FK → rooms | |
| `occurred_at` | timestamp | When it happened |
| `received_at` | timestamp | When we got it |
| `outcome` | enum `applied` \| `stale` | `stale` = arrived after a newer event, recorded but not applied |

## Room lifecycle

```mermaid
stateDiagram-v2
    occupied --> dirty: checkout (creates cleaning task)
    dirty --> ready: cleaning task completed
    ready --> occupied: checkin
```

### Rules
- **Checkout** → status `dirty`; create a cleaning task unless one is open; cancel open guest-request tasks; archive notes.
- **Complete cleaning task** → task `done`; room `ready` **only if it is `dirty`** (if a booking event moved it meanwhile, the room keeps that status).
- **Checkin** → status `occupied`; `arriving_today = false`.
- **Booking events** (from the UI or the feed) go through one function, `apply_booking_event`:
  1. `event_id` already stored → duplicate, change nothing.
  2. `occurred_at` older than `rooms.last_booking_event_at` → store as `stale`, change nothing.
  3. Otherwise apply the checkout/checkin rule and set `last_booking_event_at`.
- The UI buttons are **strict** (checking out a room that isn't occupied is a 409). The events feed is **lenient**: external events are applied in time order whatever the current status, because the booking system is the source of truth about guests.

### Sample events, worked through
| Event | Result |
|---|---|
| e1 checkout 101 @10:00 | applied → 101 dirty, 1 cleaning task |
| e1 again | duplicate → nothing |
| e2 checkin 102 @14:00 | applied → 102 occupied, last event 14:00 |
| e3 checkout 102 @09:00 | 09:00 < 14:00 → stale → nothing |

Final: **101 dirty with one cleaning task, 102 occupied.** ✓

## Seed data (also used by *Reset demo*)
- Staff: Ana, Ravi, Mei, Joseph.
- Rooms (10):

| Room | Status | Arriving today | Notes |
|---|---|---|---|
| 101 | occupied | | |
| 102 | occupied | | |
| 103 | dirty | ✓ | open cleaning task, assigned to Ana |
| 104 | occupied | | one open guest task + one note, to show requests on the board |
| 105 | ready | ✓ | |
| 201 | occupied | | |
| 202 | dirty | | open cleaning task, unassigned |
| 203 | occupied | | |
| 204 | ready | ✓ | |
| 205 | ready | | |

All rooms start with `last_booking_event_at = null`, so the sample events apply cleanly after a reset.
