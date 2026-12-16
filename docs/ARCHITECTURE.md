# Architecture

## Overview

One Vercel project. Vercel serves the built React app and runs FastAPI as a Python serverless function for every `/api/*` path, on the same domain, so the reviewer gets one URL and there is no CORS setup. Data lives in Neon Postgres.

```mermaid
flowchart LR
    Staff["Staff phone<br/>Board  /"] -->|HTTPS, poll every 5s| Vercel
    Guest["Guest<br/>/guest"] --> Vercel
    Feed["Booking system<br/>(events.jsonl)"] -->|POST /api/events| Vercel
    subgraph Vercel["Vercel project (one domain)"]
        Static["Built React app<br/>(static, CDN)"]
        API["FastAPI<br/>Python function, /api/*"]
    end
    API -->|pooled connection| DB[("Neon Postgres<br/>SQLite locally")]
    API -->|extract_request| LLM["OpenRouter<br/>free model"]
```

## Stack
| Layer | Choice | Why |
|---|---|---|
| API | Python 3.12, FastAPI | Brief prefers Python; Pydantic validation and `/docs` for free |
| Data | SQLModel on Neon Postgres (SQLite locally and in tests) | One class is both the table and the schema; small codebase |
| Front end | React, Vite, TypeScript, Tailwind, TanStack Query | Fast to build; Query handles loading/error/refetch states cleanly |
| LLM | OpenRouter free model via the `openai` SDK | Free; OpenAI-compatible, so the provider is swappable |
| Tests | pytest + FastAPI `TestClient`; one Playwright test | |
| Hosting | Vercel (front end + FastAPI function) + Neon Postgres, both free | Doesn't sleep, stays up for weeks, deploys on every push, keys in env vars |

Not used, on purpose: WebSockets (polling is enough for 10 rooms, and serverless functions can't hold sockets open), auth (brief says no account), a migrations tool (`create_all` + seed-if-empty on startup, both idempotent; add Alembic when the schema starts changing), a task queue (the LLM call is a few seconds and runs inside the request).

## Deployment

| Piece | Where | Notes |
|---|---|---|
| React app | Vercel static output | Built with `npm run build`; unknown paths fall back to `index.html` so `/guest` works on refresh |
| FastAPI | Vercel Python function | `api/index.py` imports `backend/app/main.py`; `vercel.json` rewrites `/api/*` to it. Dependencies come from the root `requirements.txt`, exported from `backend/uv.lock` (`uv export --no-dev --no-hashes --no-emit-project -o ../requirements.txt`); re-export after changing back-end dependencies. Vercel's newer multi-service setup (`services` in `vercel.json`) was skipped while it is in beta |
| Database | Neon free Postgres | **Pooled** connection string in `DATABASE_URL`, so many short-lived function calls don't run out of connections |
| Secrets | Vercel environment variables | `OPENROUTER_API_KEY`, `DATABASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODEL`. Never in the repo or the client |
| Deploys | GitHub → Vercel | Every push to `main` deploys; pull requests get preview URLs. Needs the Vercel GitHub App on the repo; until then, `vercel deploy --prod` from the repo root uploads the source and Vercel builds it |
| Database | Neon via the Vercel Marketplace | Created with `vercel integration add neon` (region `iad1`, next to the functions); it sets `DATABASE_URL` (pooled) and related variables on the project |

What serverless changes in the code:
- No lasting disk, so no SQLite in production.
- No shared memory between copies, so the rate limit is a database query, not an in-memory counter.
- Each copy starts fresh, so startup work (`create_all`, seed-if-empty) must be quick and safe to repeat.
- Slow first request after idle is about a second, not the 30–60s of hosts that sleep.

Deploy as soon as the first endpoints work (day 1), so hosting problems show up early.

## Code layout

```
backend/
  app/
    main.py            app, error handlers, startup (create tables, seed if empty)
    db.py              engine, session
    models.py          SQLModel tables
    schemas.py         request/response shapes
    seed.py            demo data
    services/
      rooms.py         apply_booking_event, checkout, checkin, complete_task
      guest_requests.py  create → extract → save, resolve, dismiss
      llm.py           extract_request(text) → ExtractionResult  (the only file that knows about OpenRouter)
    routes/            rooms.py, tasks.py, staff.py, guest_requests.py, events.py, demo.py
  tests/
frontend/
  src/
    api.ts             typed fetch wrapper, error shape
    pages/Board.tsx, Guest.tsx
    components/        RoomCard, RoomSheet, StatusTabs, ReviewInbox, …
```

Routes are thin: they validate input and call a service. All rules live in `services/`, which is what the tests target.

## Main flows

### Check out → clean → ready
```mermaid
sequenceDiagram
    participant S as Staff (board)
    participant A as API
    participant D as DB
    S->>A: POST /rooms/101/checkout
    A->>D: store booking event (uuid, now)
    A->>D: room 101 = dirty, insert cleaning task
    A-->>S: room detail
    S->>A: PATCH /tasks/7 {assignee_id: 2}
    S->>A: POST /tasks/7/complete
    A->>D: task done, room 101 = ready
    A-->>S: room detail
```
The board updates optimistically and rolls back with a message if the API refuses.

### Guest request (AI feature)
```mermaid
sequenceDiagram
    participant G as Guest
    participant A as API
    participant D as DB
    participant L as LLM
    G->>A: POST /guest-requests {room, text}
    A->>A: validate (room exists & occupied, 1–500 chars, rate limit)
    A->>D: save request (pending)  — nothing can be lost after this
    A->>L: extract_request(text), 10s timeout
    alt valid result, needs_review = false
        A->>D: insert tasks + notes, status processed
    else error / timeout / invalid JSON / needs_review = true
        A->>D: status needs_review + reason
    end
    A-->>G: 201 {status, tasks, notes}
```

## AI feature in detail

### Contract
```python
def extract_request(text: str) -> ExtractionResult: ...

class Item(BaseModel):
    kind: Literal["task", "note"]
    text: str            # 1–120 chars

class ExtractionResult(BaseModel):
    items: list[Item]    # 0–5
    needs_review: bool
    reason: str | None
```
`llm.py` is the only file that talks to OpenRouter. Tests replace `extract_request` with a fake.

### Guards against losing or inventing things
| Guard | Where |
|---|---|
| Raw text saved before the LLM is called | `services/guest_requests.py` |
| Room comes from the guest's form, never the model | API contract |
| Output parsed with Pydantic; any parse error → review | `llm.py` |
| `needs_review = true`, or zero items → review; nothing is created | service |
| LLM exception or 8s timeout → review, reason "AI unavailable" | service |
| Primary model fails → try fallback model once, then review | `llm.py` |
| Stuck `pending` > 2 min shown in the inbox | inbox query |

If the model flags the request as unclear, **nothing** from it is put on the board, even items that looked fine; a person decides. Partial results would make it harder to tell what the guest actually asked for.

### Prompt (draft)
System:
```
You turn a hotel guest's message into housekeeping items for staff.

Return JSON only, matching this schema:
{"items": [{"kind": "task" | "note", "text": string}], "needs_review": boolean, "reason": string | null}

- task: something staff must do (bring, replace, fix, clean).
- note: something staff must know or avoid doing (skip cleaning, do not disturb, late checkout wish).
- One item per distinct request. Write each as a short instruction for staff, max 12 words.
- Only include what the guest actually asked for. Never add services, times or details they didn't mention.
- Set needs_review = true, with a short reason and no items, if the message is unclear, not about
  housekeeping, asks for something staff can't decide alone (refunds, complaints, medical), or you are unsure.
```
User: the guest's text, inside clear delimiters so it can't override the instructions.

Settings: `temperature = 0`, `response_format` JSON schema when the model supports it, otherwise JSON mode.

### Configuration
| Env var | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Secret, server only |
| `LLM_MODEL`, `LLM_FALLBACK_MODEL` | Free models chosen at build time |
| `DATABASE_URL` | Neon pooled connection string in production; defaults to local SQLite |

## Front end

- Routes: `/` (board), `/guest` (guest request form).
- Board: three status tabs on a phone, three columns from ~900px. Header shows *Needs review (n)* when there is anything to review, and *Reset demo* in a menu.
- Room sheet: bottom sheet with one primary action for the room's status — *Check out* (occupied), *Assign* + *Mark cleaned* (dirty), *Check in* (ready) — plus tasks and notes.
- Data: TanStack Query; `GET /api/rooms` refetched every 5s and after each action. Optimistic updates with rollback.
- States: skeleton cards, empty message per group, error banner with *Retry*, toast for failed actions.
- Visual theme and fonts: Cervo-based (cream, forest green, Geist + Geist Mono); see [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## Security and abuse (public demo)
- No secrets in the client or the repo; `.env` is git-ignored.
- Guest requests: 500-char limit, LLM timeout, and a rate limit per IP (e.g. 5/min) checked by counting that IP's recent rows in `guest_requests`. The IP is stored only as a keyed hash (HMAC) that changes daily.
- The guest's text is sent to the LLM as a JSON string (so it can't close a delimiter and add instructions), with output strictly validated, so prompt injection can at worst produce a request that goes to review.
- Anyone can change demo data; *Reset demo* restores it.

## Tests
| Test | Covers |
|---|---|
| checkout creates one cleaning task, room dirty | B3 |
| completing cleaning task → ready | B5 |
| invalid transition → 409 with message | validation |
| sample `events.jsonl` → 101 dirty + 1 task, 102 occupied | S1 |
| guest request, fake LLM success → task + note on the room | G2 |
| guest request, fake LLM error / unclear → needs_review, text kept, nothing created | G3, G4 |
| Playwright at 375px: check out → assign → mark cleaned | phone flow |
