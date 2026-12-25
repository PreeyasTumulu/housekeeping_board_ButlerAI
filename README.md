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
- **Manager view** (`/manager`, round two): one screen for one manager running a 500-room hotel. It shows the whole building, a ranked list of what to do next, and a fix on every problem. Front end only, on a simulated day. See [the design notes](docs/MANAGER_VIEW.md).

## Docs
- [Product requirements](docs/PRD.md)
- [Architecture and AI feature](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Data model](docs/DATA_MODEL.md)
- [Plan](docs/PLAN.md)
- [Manager view for 500 rooms](docs/MANAGER_VIEW.md)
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
- I kept it small: no logins, WebSockets or extra screens. The brief asks for a demo anyone can open, and polling every 5 seconds is plenty for 10 rooms.
- The board's buttons and the booking feed share one code path, `apply_booking_event`, so repeated and late events are handled the same way everywhere. A staff checkout is just an event with a fresh id.
- A partial unique index in the database allows only one open cleaning task per room, so a race can't create a second one.
- The AI can't put anything on the board unchecked. The guest picks the room, the text is saved before the model is called, the output is validated with Pydantic, and anything unclear (or any error) goes to a person in the *Needs review* inbox.
- The model is a free one on OpenRouter, behind one function (`extract_request`) with a fallback model. Switching provider means changing one file, and the tests use a fake.
- It's hosted free on Vercel and Neon. The React app and the FastAPI function share one domain, so there's no CORS setup and nothing goes to sleep.
- I added Check in, which the brief doesn't ask for, so a room can go round the whole cycle in the demo.
- The design takes the colours, type and square corners of [cervo.swiss](https://cervo.swiss/en) but uses its own layout ([audit](docs/UI_AUDIT_CERVO.md)).

## Trade-offs
- Changes reach other phones by polling, so two people see each other's updates within 5 seconds. That works for one floor; a big hotel would want live updates.
- The AI call runs inside the request, so the guest waits a few seconds for the answer. A queue would make the page faster but adds moving parts. A request that never finishes shows up in the review inbox after 2 minutes, so it isn't lost.
- Free models are rate-limited and get added and removed. Two of the ones I tried returned 429 most of the time, which is why the model is an environment variable. When both models fail, the request goes to review.
- There are no accounts, so anyone with the link can reset the demo. A real hotel would need logins.
- Tables are created on start-up, with no migrations tool. I'd add Alembic once the schema has to change with real data in it.
- *Reset demo* and *Dismiss* ask for confirmation. Undo would be nicer, but it needs soft deletes.

## What I'd do next
1. Move to a paid LLM provider that doesn't keep prompts, since real guest messages are personal data.
2. Show staff the guest's own words next to each task the AI created, so they can check it at a glance.
3. Accept guest requests in any language and translate them for staff.
4. Mark urgent requests (a leak before towels) and send the guest a short reply saying what will happen.
5. Add logins with two roles, housekeeper and supervisor, where only supervisors can reset or dismiss.
6. Replace polling with server-sent events once there are more rooms or more people on the board.

## How I used AI tools
I built this with Claude Code, one phase at a time. Claude drafted the plan and the PRD, architecture, API and data model docs; I made the product calls (scope, the review inbox as the AI feature, the hosting) and approved each phase before the next one started.

For the design I picked cervo.swiss as the reference. Claude audited it in a browser (fonts, colours, components, accessibility) and proposed a design system, and I approved it before any UI code was written.

Claude wrote most of the code and the tests. Each change ran against the pytest suite, and the front end against a Playwright test on a phone-sized screen.

Before submitting I ran two reviews on the finished app. A UI audit (Vercel's web interface guidelines plus an axe accessibility scan) found that error messages were hidden behind open sheets, and a contrast problem on the guest page. A code review found that two demo resets at the same moment failed, and that one bad line in a booking feed rejected the whole batch. Each fix came with a test.

It needed correcting along the way. The first free model it chose was rate-limited most of the time, and its first fix for the hidden error message didn't work, because a modal dialog makes everything outside it unreachable. Running the tests and the app caught both.

The guest-request feature itself uses a free model through OpenRouter, as described above.
