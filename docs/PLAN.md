# Housekeeping Board — Plan

Butler AI engineering internship home exercise.
Source: https://heybutler.io/join/intern-exercise (checked against the live page, nothing missing).

---

## 1. The brief, as a checklist

Each line is something the reviewers will check. Most of the plan comes from these lines.

### Required
| # | Requirement | Acceptance check |
|---|---|---|
| R1 | A board of rooms grouped by status: `occupied`, `dirty`, `ready` | All 10 rooms appear in exactly one group |
| R2 | Tap a room to see its details | A detail sheet opens with status, tasks, notes and assignee |
| R3 | Assign a cleaner | Pick a name and it's saved on the cleaning task |
| R4 | Mark it cleaned | Completes the cleaning task, so the room becomes `ready` |
| R5 | Check the guest out | Room becomes `dirty`, and exactly one cleaning task is created |
| R6 | Works well on a phone | Usable at 375px width, one or two taps for the main actions |
| R7 | The API stores rooms and tasks, and the board uses it for everything | No state lives only on the client |
| R8 | 10 made-up rooms, including 101, 102 and 103 | Seeded on first start |
| R9 | A guest types a free-text request, and an LLM turns it into tasks or notes for the right room | The example sentence gives 1 task (towels) + 1 note (skip cleaning) on the right room |
| R10 | If the request is unclear or the LLM fails, staff can review it. Nothing is silently lost or made up | Raw text is always stored first. Failures land in a "Needs review" inbox |

### Judged on "good taste"
- **Interface:** clear and calm, understood without instructions, main actions in one or two taps.
- **Details:** loading, empty and error states are all handled.
- **Back end:** simple data model, clear API names, sensible validation, helpful errors.
- **Restraint:** nothing we can't justify. Fewer things done well beats more features.

### Stretch goals (only once everything above works)
- **S1 Messy updates:** booking events can arrive twice or out of order. Rooms must still end up correct.
  The sample `events.jsonl` must end with **101 = dirty with one cleaning task** and **102 = occupied**.
- **S2 Priority:** rooms with a guest arriving today are shown first.

### Submission
1. A public live link that works without setup or an account, stays up at least 2 weeks, and keeps API keys private.
2. A demo video of 5 minutes or less.
3. A short note: decisions made, what we'd do next, how AI tools were used.
4. Code with **a few useful tests**. In the interview they'll walk through it and ask for a small change, so the code has to stay simple enough to change live.

---

## 2. Scope decisions (restraint)

| In | Out (and why) |
|---|---|
| R1–R10 | Login and roles: the brief says "no setup or account" |
| S1 messy updates: about 30 lines of logic plus tests, and a strong talking point | WebSockets: polling every few seconds is simpler and good enough for 10 rooms |
| S2 priority: one boolean and a sort order | Auto-assign, shift summaries, voice input, translation: not asked for |
| A small "Check in" action on `ready` rooms, so the demo can loop back to `occupied` | Inventory, maintenance, hotel booking-system (PMS) integration |
| A "Reset demo" action, so a public link that strangers click stays usable | Database migrations tool: `create_all` on startup is enough at this size |

Every item in the "In" column needs a sentence of justification in the final note.

---

## 3. Data model

Four tables, plus one for stretch goal S1.

```
staff           id, name                                 (seeded: 4 cleaners)
rooms           number PK ("101"), status: occupied|dirty|ready,
                arriving_today: bool, last_booking_event_at: timestamp|null
tasks           id, room_number FK, kind: cleaning|guest_request,
                description, status: open|done, assignee_id FK|null,
                guest_request_id FK|null, created_at, completed_at
notes           id, room_number FK, text, guest_request_id FK|null, created_at
guest_requests  id, room_number|null, text (raw, always kept),
                status: processed|needs_review|resolved|dismissed,
                reason (why it needs review), created_at
booking_events  event_id PK, type: checkin|checkout, room_number,
                occurred_at, received_at, applied: bool          (S1)
```

Rules the database enforces:
- At most **one open cleaning task per room** (partial unique index). This is what keeps duplicate checkouts harmless.
- `event_id` is the primary key, so a repeated event can't be stored twice.

Tasks vs notes: a **task** is something a person does (bring towels). A **note** is information staff should see (guest asked to skip cleaning today). The brief says "tasks or notes", so we keep two plain tables rather than one table with a type flag.

---

## 4. Room lifecycle and the messy-updates rule

```
occupied --checkout--> dirty (+1 cleaning task) --task completed--> ready --checkin--> occupied
```

One function, `apply_booking_event(room, type, occurred_at)`, used by the UI buttons **and** by `POST /events`:
1. If the `event_id` was already seen, do nothing and return the current room (duplicate).
2. If `occurred_at` is older than `room.last_booking_event_at`, record the event but don't apply it (it arrived late and is stale).
3. Otherwise apply it. Checkout sets the room to `dirty` and creates a cleaning task if none is open. Checkin sets it to `occupied`.

The UI's "Check out" uses `occurred_at = now()`. The UI endpoints are strict and return 409 if, for example, a `dirty` room is checked out. The `/events` feed is lenient, because external systems are messy.

Against the sample file: e1 is applied, the second e1 is a duplicate, e2 is applied at 14:00, and e3 at 09:00 is older than 14:00, so it's ignored. **101 is dirty with 1 task, and 102 is occupied.** ✓

---

## 5. API (FastAPI, JSON)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/rooms` | Board data: rooms with status, open-task count, assignee, flags. Sorted with arriving-today first |
| GET | `/api/rooms/{number}` | Room detail: tasks, notes |
| POST | `/api/rooms/{number}/checkout` | Guest checks out → `dirty` + cleaning task |
| POST | `/api/rooms/{number}/checkin` | `ready` → `occupied` |
| GET | `/api/staff` | Cleaners for the assign picker |
| PATCH | `/api/tasks/{id}` | `{ "assignee_id": 2 }` |
| POST | `/api/tasks/{id}/complete` | Completing the cleaning task makes the room `ready` |
| POST | `/api/guest-requests` | `{ "room_number": "101", "text": "..." }` → saved, LLM run, returns what was created or `needs_review` |
| GET | `/api/guest-requests?status=needs_review` | Review inbox |
| POST | `/api/guest-requests/{id}/resolve` | Staff confirms or edits the items, or dismisses the request |
| POST | `/api/events` | Booking events, one or a JSONL batch (S1) |
| POST | `/api/demo/reset` | Re-seed the demo data |

Errors use one shape: `{ "error": { "code": "invalid_transition", "message": "Room 101 is already dirty." } }`.
Status codes: 404 unknown room or task, 409 invalid transition, 422 validation (Pydantic), 429 rate limit on guest requests. An LLM failure still returns 201, because the request was saved; its status is `needs_review`.

> The detailed docs (`PRD.md`, `DATA_MODEL.md`, `API.md`, `ARCHITECTURE.md`) refine this plan and are the source of truth where they differ.

---

## 6. AI feature: guest request → tasks and notes

Flow (nothing can be lost):
1. **Save the raw request first** (`guest_requests`, status pending).
2. Call Claude with **structured output** (tool use with a strict JSON schema):
   `{ items: [{ kind: "task" | "note", text }], needs_review: bool, reason }`.
   The room comes from the guest form, not from the LLM, so it can't invent a room.
3. **Validate.** The schema must parse, and the text must be non-empty and short. Anything off goes to `needs_review` with a reason.
4. On success, create the tasks and notes linked to the request, and mark it `processed`. On an LLM error or timeout, mark it `needs_review` with reason "AI unavailable".
5. The board shows a **"Needs review" inbox** with a count badge. Staff see the raw text and can add the items by hand or dismiss it.

Prompt rules: extract only what the guest asked for, and never add services. If the request is ambiguous, off-topic or not about housekeeping, set `needs_review`.

**Decision:** option 1 only (structured extraction + review inbox). The other ideas (quoting the guest's words, multilingual, urgency, state checks, guest reply) are listed under "what we'd do next" in the note.

Provider: **OpenRouter, free models** (OpenAI-compatible API, called with the official `openai` Python SDK pointed at `https://openrouter.ai/api/v1`).
- Model chosen by an env var (`LLM_MODEL`, a `:free` model picked at build time for reliable JSON output), with a second free model as fallback. Free models get added and removed, so neither is hard-coded.
- Ask for JSON via `response_format` (JSON schema where the model supports it), then **always validate with Pydantic**. Bad JSON, an error or a timeout sends the request to `needs_review`, which is the behaviour the brief asks for anyway.
- Free-tier limits: requests per minute and per day are capped (check the current numbers at build time). Plenty for reviewers, but the per-IP rate limit protects the daily quota, and hitting the cap ends up in review, not lost.
- Some free models may log prompts. Fine for made-up demo data; the note will say a real hotel would use a paid, no-logging provider.
- Key: `OPENROUTER_API_KEY`, only in the server's environment and a git-ignored `.env`.
Why hosted and not a local model like Ollama: the live link must run on free hosting (no GPU, roughly 512 MB RAM), which can't run even a small local model at a usable speed. Small local models are also less reliable at strict JSON and more likely to add things the guest didn't say. The LLM sits behind one function, `extract_request(text) -> ExtractionResult`, so changing provider (Ollama, Gemini, OpenAI) is a one-file change, and the tests use a fake.
Abuse guard (the link is public): 500-character limit and a per-IP rate limit counted in the database (serverless copies don't share memory). The key lives only in a server environment variable.

Guest entry point: a separate `/guest` page (pick a room, type a request). On the board, staff can also "Add guest request" for a room.

---

## 7. Front end and UX

- **Phone first.** The three statuses are a segmented tab bar with counts (Occupied · Dirty · Ready). On wider screens they become three columns.
- **Room card:** big room number, status shown as color + icon + text, assignee, open-task count, an "Arriving today" chip.
- **Tap a card** to open a bottom sheet with **one primary button for the room's state**:
  occupied → *Check out* · dirty → *Assign* + *Mark cleaned* · ready → *Check in*.
  So every main action takes one or two taps.
- **States:** skeleton cards while loading, a friendly empty state per column, an error banner with *Retry*, and optimistic updates that roll back with a toast if the server refuses.
- Refresh by polling every 5s (TanStack Query) plus refetch after each action.
- **Theme, fonts and look (decided):** based on cervo.swiss; see [UI_AUDIT_CERVO.md](UI_AUDIT_CERVO.md) and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

---

## 8. Stack and hosting

- **Back end:** Python 3.12, FastAPI, SQLModel (SQLAlchemy + Pydantic), `uv`, pytest. SQLite locally, Postgres in production (Neon free tier).
- **Front end:** React + Vite + TypeScript + Tailwind (+ shadcn/ui if it fits the chosen theme), TanStack Query.
- **Hosting (decided): Vercel + Neon, both free.**
  - **Vercel** serves the built React app and runs FastAPI as a Python serverless function under `/api`, on the same domain (one URL, no CORS). Free Hobby plan, doesn't sleep, auto-deploys from GitHub.
  - **Neon** provides Postgres. Use the **pooled** connection string so short serverless calls don't exhaust connections.
  - Secrets (`OPENROUTER_API_KEY`, `DATABASE_URL`) only in Vercel's environment settings.
  - Serverless means no lasting disk and no shared memory, so: no SQLite in production, and the guest-request rate limit counts recent requests in the database instead of in memory.
  - Rejected: Replit (always-on needs a paid plan), Render (free tier sleeps, free Postgres expires), Railway/Fly.io (trial credit only), Supabase (pauses after a week idle; fine as a fallback database with a daily ping).
  - Confirm current free-tier limits when setting up.

---

## 9. Tests (a few, all useful)

Back end (pytest, using a fake LLM client):
1. Checkout makes the room `dirty` and creates exactly one cleaning task.
2. Completing the task makes the room `ready`.
3. Invalid transition returns 409 with a clear message.
4. **The sample `events.jsonl` ends with 101 dirty + 1 task and 102 occupied.**
5. Guest request with a good LLM response creates a task and a note on the right room.
6. LLM failure or unclear request goes to `needs_review`, and the raw text is kept.

Front end: one Playwright smoke test at phone size (check out → assign → mark cleaned).

---

## 10. Documents (next phase), kept short

1. `docs/PRD.md`: problem, users, stories, scope, success criteria (from §1–2).
2. `docs/ARCHITECTURE.md`: diagram, request flow, AI flow, hosting.
3. `docs/API.md`: endpoints, examples, errors (plus FastAPI's auto `/docs`).
4. `docs/DATA_MODEL.md`: tables, rules, lifecycle.
5. `README.md`: live link, run locally, tests, decisions, trade-offs, next steps, how AI tools were used. This is also the base for the submission note.

---

## 11. Claude Code skills to use, by phase

| Phase | Skill | Why |
|---|---|---|
| Whole build | `ponytail` (lite) | Matches the brief's "restraint" criterion: smallest code that works |
| AI feature | (none needed) | OpenRouter uses the OpenAI-style API; check its docs for the current free models and limits |
| Back-end tests | `python-testing-patterns` | pytest fixtures, fake LLM client |
| Front-end design | `frontend-design` or `design-taste-frontend` (app-screen mode) | Apply your chosen theme with intent, avoid a template look |
| Components | `shadcn` | If we use shadcn/ui |
| Polish | `emil-design-eng` | Bottom sheet, transitions, small details |
| UI audit | `web-design-guidelines` | Accessibility and UX check before submitting |
| E2E test | `playwright-best-practices` | Mobile smoke test |
| Before submitting | `code-review`, `simplify` | Catch bugs, cut anything we can't justify |
| Bugs | `systematic-debugging` | When something breaks |
| Submission note | `humanizer` | So the note reads like you wrote it |

---

## 12. Timeline (about 1.5 days)

| When | Work |
|---|---|
| Day 1, 1–2 h | Documents (§10) |
| Day 1, 3–4 h | Back end: models, seed, lifecycle, API, AI feature, events, tests |
| Day 1 end | Deploy to Vercel + Neon as soon as the first endpoints work, to find hosting problems early |
| Day 2, 4 h | Front end with your theme: board, sheet, review inbox, guest page, all states |
| Day 2, 2 h | Playwright smoke test, audit and polish, final deploy, README and note, record the video |

## 13. Open decisions for you
1. Theme, fonts and reference site for the front end.
2. ~~Hosting choice~~ — decided: Vercel + Neon (§8).
3. Guest entry: a separate `/guest` page (planned) or only the staff-side "Add request".
