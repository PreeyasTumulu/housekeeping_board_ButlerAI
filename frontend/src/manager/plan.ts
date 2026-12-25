/**
 * Turns the state of 500 rooms into a short list of things to do, most urgent first.
 *
 * One rule does most of the work: slack = when the guest is due, minus when the room will be ready.
 * Below zero, somebody will be standing in the lobby.
 */

import {
  assign, clock, copy, forecast, HANDOVER, moveGuest, onShift, OPEN, plans, sendForRequest, span, spareFor, spread, travel, unassigned, workLeft,
  type Cleaner, type World,
} from './sim.ts'

export type Kind = 'waiting' | 'late' | 'request' | 'unstaffed' | 'quiet'
export type Fix = { label: string; result: string; apply: (w: World) => void }
export type Alert = {
  id: string
  kind: Kind
  rooms: number[]
  due: number // minutes until a guest feels it; below zero, they already do
  title: string
  why: string
  vip: boolean
  fixes: Fix[] // best first
}
type Draft = Omit<Alert, 'fixes'> & { fixes: (w: World) => Fix[] }

const REQUEST_LIMIT = 20
const NEARLY = 10 // a room this close to done is worth waiting for
const QUIET_FROM = 14 * 60

/** How far ahead to warn. Two hours is enough to act on; at the start of the day, look as far as 11:30. */
const horizon = (t: number) => Math.max(t + 120, 11 * 60 + 30)

// ---------- who could clean it ----------

export type Option = { cleaner: Cleaner; readyAt: number; busyUntil: number; floors: number }

/** Every cleaner who could take this room next, soonest finish first, nearest floor as the tie-break. */
export function cleanersFor(w: World, i: number): Option[] {
  const p = plans[i]
  const r = w.rooms[i]
  const pinned = new Map<number, number>()
  w.rooms.forEach((x, j) => {
    if (x.cleaner !== null && x.pin !== null && j !== i && x.status !== 'cleaning')
      pinned.set(x.cleaner, (pinned.get(x.cleaner) ?? 0) + workLeft(w, j) + 4)
  })
  return w.cleaners
    .filter((c) => onShift(c, Math.max(w.t, Math.min(c.from, w.t + 30))))
    .map((c) => {
      const busyUntil = Math.max(w.t, c.from, c.freeAt)
      const start = busyUntil + (pinned.get(c.id) ?? 0) + travel(c.floor, p.floor)
      const readyAt = Math.max(start, r.status === 'guest' && !r.out ? p.dueOut ?? 0 : 0) + workLeft(w, i)
      return { cleaner: c, readyAt, busyUntil, floors: Math.abs(c.floor - p.floor) }
    })
    .filter((o) => o.readyAt <= o.cleaner.to + 15)
    .sort((a, b) => a.readyAt + a.floors / 2 - (b.readyAt + b.floors / 2))
}

function arrivalFixes(w: World, i: number): Fix[] {
  const r = w.rooms[i]
  if (!r.arrival) return []
  const { eta } = r.arrival
  const fixes: Fix[] = []
  if (r.status === 'cleaning' && r.cleaner !== null && w.cleaners[r.cleaner].freeAt - w.t <= NEARLY) return []

  const best = r.status === 'cleaning' ? undefined : cleanersFor(w, i)[0]
  const alreadyNext = best && r.pin !== null && r.cleaner === best.cleaner.id
  const inTime = best && best.readyAt <= eta
  if (best && !alreadyNext) {
    const gap = eta - best.readyAt
    fixes.push({
      label: `Send ${best.cleaner.name}`,
      result: `Ready ${clock(best.readyAt)}, ${gap >= 0 ? `${span(gap)} to spare` : `${span(-gap)} late`}`,
      apply: (x) => assign(x, i, best.cleaner.id),
    })
  }
  const spare = spareFor(w, i)
  if (spare !== null) {
    const move = {
      label: `Move to ${plans[spare].number}`,
      result: `${plans[spare].type}, clean now`,
      apply: (x: World) => moveGuest(x, i, spare),
    }
    // A clean that makes it in time keeps the guest's room. If it can't, moving them is the faster promise.
    if (inTime && !r.arrival.here) fixes.push(move)
    else fixes.unshift(move)
  }
  return fixes
}

/** Why a room won't make it, in a few words. */
export function blocker(w: World, i: number): string {
  const r = w.rooms[i]
  if (r.status === 'guest' && !r.out) return `Guest leaves ${clock(plans[i].dueOut!)}`
  if (r.cleaner === null) return 'Nobody assigned'
  const c = w.cleaners[r.cleaner]
  if (r.status === 'cleaning') return `${c.name} finishes at ${clock(c.freeAt)}`
  if (r.pin !== null) return `Next for ${c.name}`
  const before = w.rooms.filter((x, j) => x.cleaner === c.id && j < i && workLeft(w, j) > 0).length
  return before ? `${c.name} has ${before} room${before > 1 ? 's' : ''} first` : `On ${c.name}'s list`
}

// ---------- the list ----------

export function findAlerts(w: World, readyAt: number[]): Alert[] {
  const alerts: Draft[] = []

  w.rooms.forEach((r, i) => {
    if (r.arrival && (r.arrival.here || (readyAt[i] > r.arrival.eta && r.arrival.eta <= horizon(w.t)))) {
      const { eta, here, guest, vip } = r.arrival
      const wait = w.t - eta
      const late = readyAt[i] - eta
      alerts.push({
        id: `room-${i}`, kind: here ? 'waiting' : 'late', rooms: [i], vip,
        due: (here ? -wait : eta - w.t) - (vip ? 30 : 0),
        title: here ? `${guest} is waiting, ${wait < 1 ? 'just arrived' : span(wait)}` : `${guest} due ${clock(eta)}`,
        why: `${blocker(w, i)}${here ? '' : late < 600 ? `, ${span(late)} late` : ', no finish time'}`,
        fixes: (x) => arrivalFixes(x, i),
      })
    }
  })

  const quiet = plans.filter((p) => p.quiet && w.rooms[p.i].service && !w.rooms[p.i].called).map((p) => p.i)
  if (quiet.length && w.t >= QUIET_FROM) {
    alerts.push({
      id: 'quiet', kind: 'quiet', rooms: quiet, vip: false, due: 90,
      title: `${quiet.length} rooms not seen since morning`, why: 'Do not disturb sign still up',
      fixes: () => [{
        label: 'Have them called', result: 'A supervisor rings each room',
        apply: (x) => quiet.forEach((i) => { x.rooms[i].called = true }),
      }],
    })
  }

  for (const q of w.requests) {
    const age = w.t - q.at
    if (age < REQUEST_LIMIT || q.sent || q.doneAt <= w.t) continue
    alerts.push({
      id: `request-${q.id}`, kind: 'request', rooms: [q.room], vip: false, due: REQUEST_LIMIT - age,
      title: q.text, why: `Asked ${span(age)} ago, nobody has gone`,
      fixes: (x) => {
        const near = x.cleaners.filter((c) => onShift(c, x.t))
          .sort((a, b) => Math.abs(a.floor - plans[q.room].floor) - Math.abs(b.floor - plans[q.room].floor))[0]
        return near ? [{
          label: `Send ${near.name}`, result: `Now on floor ${near.floor}`, apply: (y) => sendForRequest(y, q.id),
        }] : []
      },
    })
  }

  // Rooms nobody has are one problem per missing cleaner, not one per room.
  if (w.t < HANDOVER) {
    for (const rooms of runs(unassigned(w))) {
      if (rooms.length < 3) continue
      const floors = [...new Set(rooms.map((i) => plans[i].floor))]
      alerts.push({
        id: `unstaffed-${plans[rooms[0]].floor}`, kind: 'unstaffed', rooms, vip: false, due: w.t < OPEN + 120 ? -1 : 0,
        title: `${rooms.length} rooms have no cleaner`,
        why: `Floor${floors.length > 1 ? 's' : ''} ${floors.join(' and ')}, cleaner off sick`,
        fixes: (x) => {
          const loose = rooms.filter((i) => x.rooms[i].cleaner === null)
          const trial = copy(x)
          spread(trial, loose)
          const crew = new Set(loose.map((i) => trial.rooms[i].cleaner))
          return loose.length ? [{
            label: 'Share out', result: `Between ${crew.size} cleaners with time`, apply: (y) => spread(y, loose),
          }] : []
        },
      })
    }
  }

  // Work out the fixes in order on a scratch copy, so two alerts never suggest the same spare room,
  // and the times shown already count the fixes above them.
  const scratch = copy(w)
  return alerts.sort((a, b) => a.due - b.due).map((a) => {
    const fixes = a.fixes(scratch)
    fixes[0]?.apply(scratch)
    return { ...a, fixes }
  })
}

/** Split sorted room indexes into neighbouring stretches. */
function runs(rooms: number[]): number[][] {
  const out: number[][] = []
  for (const i of rooms) {
    const last = out.at(-1)
    if (last && i - last.at(-1)! <= 12) last.push(i)
    else out.push([i])
  }
  return out
}

/**
 * Apply the best fix for every alert, then look again: sending someone to one room can delay another.
 * Three rounds settle it. Returns how many fixes were made.
 */
export function fixAll(w: World): number {
  let made = 0
  for (let round = 0; round < 3; round++) {
    const fixable = findAlerts(w, forecast(w)).filter((a) => a.fixes.length)
    if (!fixable.length) break
    for (const a of fixable) a.fixes[0].apply(w)
    made += fixable.length
  }
  return made
}

/** One sentence that says how the hotel is doing. */
export function headline(w: World, alerts: Alert[]): string {
  const count = (k: Kind) => alerts.filter((a) => a.kind === k).length
  const [waiting, late] = [count('waiting'), count('late')]
  const loose = alerts.filter((a) => a.kind === 'unstaffed').reduce((n, a) => n + a.rooms.length, 0)
  const guests = (n: number) => `${n} guest${n > 1 ? 's' : ''}`
  if (waiting && late) return `${guests(waiting)} waiting for a room, ${late} more about to be`
  if (waiting) return `${guests(waiting)} waiting for a room`
  if (loose && w.t < OPEN + 120) return `${loose} rooms have nobody to clean them`
  if (late) return `${late} room${late > 1 ? 's' : ''} won't be ready in time`
  if (alerts.length) return `Every arrival is covered, ${alerts.length} small thing${alerts.length > 1 ? 's' : ''} left`
  return 'Every arriving guest has a room in time'
}
