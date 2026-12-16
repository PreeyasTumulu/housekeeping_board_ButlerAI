# Housekeeping Board

A small housekeeping product for a hotel: a phone-first board of rooms, an API that stores rooms and tasks, and one AI feature that turns guest requests into tasks and notes.

Built for the Butler AI engineering internship exercise.

- **Live:** https://housekeeping-board-beta.vercel.app (guest page: [/guest](https://housekeeping-board-beta.vercel.app/guest))
- **Demo video:** _TBD_

## What it does
- **Board** of rooms grouped by *Occupied*, *Dirty* and *Ready*. Tap a room to check the guest out, assign a cleaner, mark it cleaned, or check a guest in.
- **Lifecycle:** checking out makes a room dirty and creates one cleaning task; completing it makes the room ready.
- **Guest requests:** a guest types a request on `/guest`; an LLM turns it into tasks and notes on their room. Anything unclear, or any AI failure, goes to a *Needs review* inbox. The original text is always kept.
- **Booking events** (stretch): `POST /api/events` accepts repeated and late events and still ends up correct.
- **Arrivals first** (stretch): rooms with a guest arriving today are listed first.

## Docs
- [Product requirements](docs/PRD.md)
- [Architecture and AI feature](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Data model](docs/DATA_MODEL.md)
- [Plan](docs/PLAN.md)
- [UI audit of the reference site](docs/UI_AUDIT_CERVO.md) and [design system](docs/DESIGN_SYSTEM.md)

## Run locally
Needs Python 3.12+ and [uv](https://docs.astral.sh/uv/).

```bash
cd backend
cp .env.example .env        # add OPENROUTER_API_KEY; without it, guest requests go to review
uv sync
uv run --env-file .env uvicorn app.main:app --reload
```
The API is at http://127.0.0.1:8000/api, with interactive docs at `/api/docs`. Locally it uses a SQLite file (`housekeeping.db`) seeded with 10 rooms on first request.

Load the brief's sample booking events:
```bash
curl -X POST http://127.0.0.1:8000/api/events -H "Content-Type: application/x-ndjson" \
  --data-binary @tests/fixtures/events.jsonl
```

Front end (Node 20+), in a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 for the board and http://localhost:5173/guest for the guest page. Vite forwards `/api` to the back end on port 8000.

Look and feel: based on cervo.swiss, see the [UI audit](docs/UI_AUDIT_CERVO.md) and [design system](docs/DESIGN_SYSTEM.md).

## Tests
```bash
cd backend && uv run pytest
```
The tests use an in-memory database and a fake LLM, so they need no key or network.

Front-end smoke test (Playwright, phone size: check out → assign cleaner → mark cleaned):
```bash
cd frontend
npx playwright install chromium   # first time only
npm run test:e2e
```
It builds the app and starts its own API on port 8001 with a separate `backend/e2e.db`, so it never touches your dev servers or data.
To run it against a deployed site instead: `BASE_URL=https://housekeeping-board-beta.vercel.app npm run test:e2e` (it resets that site's demo data).

## Decisions
_Draft — finalised for the submission note._
- **Restraint:** no logins, WebSockets or extra features; the brief asks for a demo anyone can open, and polling is enough for 10 rooms.
- **One code path for booking changes:** the board's buttons and the events feed both go through `apply_booking_event`, so duplicates and late events are handled the same way everywhere.
- **The database enforces one open cleaning task per room**, not just the code.
- **AI never decides the room and never writes straight to the board unchecked:** the guest picks the room, the text is saved first, the output is validated, and anything doubtful goes to a person.
- **Free LLM via OpenRouter,** behind one function, so the provider can change without touching the rest.
- **Hosted free on Vercel + Neon:** the React app and the FastAPI function share one domain, nothing sleeps, and every push deploys.
- **Check in** was added (not in the brief) so a room can go round the full cycle in the demo.

## Trade-offs and what's next
_To be filled in._

## How I used AI tools
_To be filled in._
