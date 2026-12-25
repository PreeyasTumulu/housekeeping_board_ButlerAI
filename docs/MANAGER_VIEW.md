# Manager view: 500 rooms on one screen

Route: `/manager`. Add `#7am`, `#11am` or `#5pm` to open at that time.

## The question
One person runs a 500-room hotel. At 7 AM, 11 AM and 5 PM they look at one screen. It has to answer, without scrolling or opening 30 floors one by one:

1. Is anything wrong?
2. What do I do first?
3. Who can do it?

The first board gives every room a card. At 11 AM in a 500-room hotel, the Occupied column alone would be over 300 cards long, and the one room that matters looks the same as the 499 that don't.

## The idea: lit windows
The hotel is drawn as a building at night. Rooms that are fine stay dim. Rooms that need the manager are lit.

Colour is kept for what needs attention. This comes from control rooms (power plants, refineries), where [high-performance displays](https://www.automation.com/article/the-high-performance-hmi) use muted colours for normal and bright ones only for problems.

| Colour | Meaning |
|---|---|
| Yellow, with the room number | Act now |
| Clay | Empty and needs cleaning |
| Jade | Clean and ready |
| Dim green | Guest in the room (a clay strip means the daily clean is due) |
| Hatched | Closed |

A room being cleaned fills from clay to jade as the work goes on. Yellow, clay and jade were checked for colour-blind viewers: the closest pair scores 11.9, where 8 is the target.

## The screen
- **Left, do next.** A ranked list. Each row has the problem, the reason and a button that fixes it. "Fix all" applies the whole list and can be undone.
- **Middle, the building.** 25 floors of 20 rooms, the lobby with the names of waiting guests, and the day's arrivals as one block per guest.
- **Right, cleaners.** Work on each person's list against the time left on their shift. Pick a name to see only their rooms.

| Job | Clicks |
|---|---|
| See what is wrong | 0 |
| Fix one problem | 1 |
| Fix everything | 1 |
| Assign any room | 2 |
| Share out a block of rooms | Drag, then 1 |
| See one cleaner's rooms | 1 |

Search takes a room, floor, cleaner, guest or words together, such as `dirty unassigned floor 14`. The building also works with arrow keys and Enter. On a phone, tapping the building opens that floor with full-size buttons.

## How rooms are ranked
**Slack = when the guest is due, minus when the room will be ready.** Below zero, somebody will be standing in the lobby.

"When the room will be ready" is not a guess per room. After every change, the app plays the rest of the day forward (about 5 ms) and reads off the answer. So a fix is only shown as solved if it really solves the problem.

The list is ordered by who feels it first: guests already waiting, requests nobody has answered, rooms with no cleaner, then rooms that will be late within two hours. VIPs move up by 30 minutes.

There are two ways to save a late room, and the screen offers the better one first:
1. **Send a cleaner**, if the room can still be ready in time.
2. **Move the guest** to a clean, empty room of the same type, if it can't.

Rooms left behind by a sick cleaner are shown as one problem, not fifteen.

## The three moments
| Time | What the manager is doing | What the screen leads with |
|---|---|---|
| 7 AM | Planning the day | Rooms with no cleaner, early arrivals who need another room |
| 11 AM | Checkouts flood in | Guests waiting, and the next two hours of late rooms |
| 5 PM | A small evening team, last arrivals | The few rooms still standing between a guest and a bed |

## Does it help?
In the simulated day, if the manager does nothing, 37 guests wait a total of 1,718 minutes. If they press "Fix all" once an hour, nobody waits. A test in `e2e/manager.spec.ts` checks this.

This is a simulation with my own assumptions, not a measured result. The real day will be messier.

## What the sample day assumes
500 rooms, 166 checkouts, 170 arrivals, 30 morning cleaners (2 off sick) and 8 in the evening. A checkout clean takes 30 to 38 minutes and a daily clean 20. That works out at about 15 rooms per person, inside the usual [12 to 16](https://www.helloshift.com/news/hotel-housekeeping-checklist). Cleaners work in room order unless told otherwise.

## Code
| File | Job |
|---|---|
| `frontend/src/manager/sim.ts` | The sample hotel, the clock and the forecast |
| `frontend/src/manager/plan.ts` | Finds problems, ranks them, works out fixes |
| `frontend/src/manager/useHotel.ts` | State, undo and moving through time |
| `frontend/src/pages/Manager.tsx` and the other files in `manager/` | The screen |

`sim.ts` and `plan.ts` are plain functions with no React, so they can move to the server or be tested alone.

## Connecting it to the real back end
The API has most of what this needs. Missing: arrival time, room type and expected checkout on a room, and shifts for staff.

"Every room Joseph is cleaning" needs no new column, because the task already links the two:

```sql
SELECT rooms.number, rooms.status
FROM rooms
JOIN tasks ON tasks.room_number = rooms.number
JOIN staff ON staff.id = tasks.assignee_id
WHERE staff.name = 'Joseph'
  AND tasks.kind = 'cleaning'
  AND tasks.status = 'open';
```

At this size I would also:
- Send only the rooms that changed, by server-sent events, instead of polling all 500 every 5 seconds.
- Add an index on `tasks (assignee_id, status)`.
- Learn cleaning times per room type and per person from finished tasks, instead of fixed minutes.
- Add an "inspected" step for hotels that check rooms before release.

## Sources
- [OPERA Cloud housekeeping board](https://docs.oracle.com/en/industries/hospitality/opera-cloud/26.2/ocsuh/t_housekeeping_using_the_housekeeping_board.htm): the room statuses hotels use
- [Daily routines in housekeeping](https://ebooks.inflibnet.ac.in/hsp04/?p=131): the shape of the day and the usual cleaning priority
- [Predicting room readiness](https://hospitalityos.tech/research/hotel-housekeeping-room-readiness-prediction): slack, and why cleaning in floor order makes guests wait
- [High-performance HMI](https://www.automation.com/article/the-high-performance-hmi): colour only for what is abnormal
- [Stacking plans](https://docs.oracle.com/en/industries/construction-engineering/primavera-unifier/26/facilities-asset-management/stackplans-10285633a.html): how property managers draw a building floor by floor
