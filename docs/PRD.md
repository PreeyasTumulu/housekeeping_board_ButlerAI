# PRD — Housekeeping Board

## 1. Problem
Housekeeping staff need to know, at a glance and on a phone, which rooms are occupied, which need cleaning and which are ready, and to move a room along with one or two taps. Guests make small requests ("extra towels", "skip cleaning today") that often get lost between the front desk and the floor.

## 2. Users
| User | Where | What they need |
|---|---|---|
| **Housekeeping staff** (main user) | Phone, on the move | See rooms by status, check a guest out, assign a cleaner, mark a room cleaned, see guest requests for a room |
| **Guest** | Phone or laptop, `/guest` page | Type a request in their own words and know it was received |
| **Staff reviewing requests** (same staff) | Phone | Handle any guest request the AI couldn't turn into tasks safely |

No accounts: anyone with the link can use the board. This is a demo requirement from the brief.

## 3. Goals
1. The board always shows the true state of every room, from the API.
2. Every main action takes one or two taps on a phone.
3. Every guest request ends up as tasks/notes on the right room, or in front of a person. None is lost or invented.

## 4. Non-goals
Logins and roles, scheduling and auto-assigning, inventory, maintenance tickets, PMS integration, notifications, multiple hotels, translation.

## 5. User stories and acceptance criteria

### Board
- **B1. See rooms by status.** As staff I see all rooms grouped into *Occupied*, *Dirty* and *Ready*, with a count per group.
  - Each room appears in exactly one group. On a phone the groups are tabs; on a wide screen, columns.
- **B2. Open a room.** Tapping a room opens its details: status, open tasks, guest notes, assigned cleaner.
- **B3. Check a guest out.** On an occupied room, one button checks the guest out.
  - The room moves to *Dirty* and exactly one cleaning task is created.
  - Open guest-request tasks for that stay are cancelled and its notes archived, since the guest has left.
- **B4. Assign a cleaner.** On a dirty room, I pick a cleaner from a short list; the name shows on the card. I can change or clear it.
- **B5. Mark cleaned.** On a dirty room, one button completes the cleaning task; the room moves to *Ready*.
- **B6. Check a guest in.** On a ready room, one button moves it to *Occupied*. (Not in the brief's list; needed so the demo can go round the full cycle.)
- **B7. Arrivals first** (stretch). Rooms with a guest arriving today are marked and listed first in their group.

### Guest requests (AI feature)
- **G1. Make a request.** As a guest I pick my room and type a request (max 500 characters). I see a confirmation either way.
- **G2. Request becomes tasks/notes.** The request is turned into tasks (things to do) and notes (things to know) on my room, and they appear on the board.
  - Example: *"Can I have extra towels, and please skip cleaning today."* → task "Bring extra towels", note "Guest asked to skip cleaning today".
- **G3. Nothing lost.** The guest's original text is saved before the AI runs. If the AI fails, times out, returns something invalid, or says the request is unclear, the request goes to *Needs review*.
- **G4. Nothing made up.** The AI can't choose the room (the guest did), and anything that fails validation goes to a person instead of the board.
- **G5. Review.** Staff see a *Needs review* count on the board. Opening it shows the original text and the reason. Staff can add tasks/notes by hand or dismiss the request.

### Booking updates (stretch)
- **E1. Messy updates.** The API accepts booking events (`checkin`, `checkout`) that may repeat or arrive late. Repeats are ignored; older events never undo newer ones.
  - The sample file ends with room 101 *dirty* with one cleaning task, and room 102 *occupied*.

## 6. UX requirements
- Clear and calm: understood without instructions, no jargon, no clutter.
- Status shown by color, icon and text together.
- Tap targets at least 44px; primary action at the bottom of the room sheet, within thumb reach.
- Loading: skeletons. Empty: a friendly line per group ("No dirty rooms. Nice."). Error: a banner with *Retry*. Failed action: the change rolls back and a short message says why.
- Board refreshes every few seconds, so two phones stay in sync.

## 7. Success criteria (for this exercise)
- Every story above works end to end from the public link, with no setup.
- The sample events file gives the expected result.
- Back-end tests cover the lifecycle, the events rules and the AI failure path.

## 8. Risks
| Risk | Mitigation |
|---|---|
| Free LLM model removed or rate-limited | Model set by env var with a fallback; failures go to review, never lost |
| Public link abused (LLM quota) | 500-char limit, per-IP rate limit |
| Free host sleeps, reviewer sees a slow first load | Vercel + Neon: neither sleeps the way Render/Replit free tiers do; first request after idle is about a second |
| Strangers change the demo data | *Reset demo* action restores the seed |
