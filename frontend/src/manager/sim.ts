/**
 * A sample 500-room hotel and a minute-by-minute model of its housekeeping day.
 *
 * Everything on the manager screen comes from here: the room states, who is cleaning what,
 * and the forecast of when each room will be ready. The day is seeded, so it is the same
 * on every load, and it reacts to what the manager does.
 */

export const FLOORS = 25
export const PER_FLOOR = 20
export const LOWEST = 2 // floor 1 is the lobby
export const OPEN = 7 * 60
export const CLOSE = 23 * 60
export const HANDOVER = 16 * 60
const RESCUE = 12 * 60 + 30

export type RoomType = 'King' | 'Twin' | 'Suite'
export type Status = 'guest' | 'dirty' | 'cleaning' | 'ready' | 'closed'

/** What was known about a room before the day started. Never changes. */
export type Plan = {
  i: number
  number: number
  floor: number
  type: RoomType
  minutes: number // full clean after checkout
  dueOut: number | null // when the guest said they would leave
  leavesAt: number | null // when they really do (hidden from the forecast)
  quiet: boolean // "do not disturb" sign up all day
  closed: string | null
}
export type Arrival = { eta: number; guest: string; vip: boolean; here: boolean }
export type Room = {
  status: Status
  service: boolean // a guest is staying and the daily clean is still to do
  cleaner: number | null
  pin: number | null // moved to the front of the cleaner's list, lowest first
  since: number // when the status last changed
  out: boolean
  arrival: Arrival | null
  called: boolean
}
export type Cleaner = {
  id: number
  name: string
  from: number
  to: number
  sick: boolean
  floor: number
  room: number | null
  freeAt: number // when the current room or break ends
  breakAt: number | null // null once taken
}
export type GuestRequest = { id: number; room: number; text: string; at: number; doneAt: number; sent: boolean }
export type World = { t: number; rooms: Room[]; cleaners: Cleaner[]; requests: GuestRequest[]; pins: number }

const STAY_MINUTES = 20
const BREAK_MINUTES = 30
const REQUEST_MINUTES = 8

// ---------- the sample day ----------

/** Small seeded random generator (mulberry32), so the demo is identical on every load. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const CREW = ['Joseph', 'Ana', 'Ravi', 'Mei', 'Lucia', 'Omar', 'Priya', 'Tomas', 'Grace', 'Hana', 'Diego', 'Farah',
  'Ivan', 'Nadia', 'Samuel', 'Leila', 'Marco', 'Asha', 'Peter', 'Yuki', 'Elena', 'Kofi', 'Sunita', 'Bruno', 'Amara',
  'Chen', 'Rosa', 'Imran', 'Vera', 'Luis', 'Noor', 'Stefan', 'Divya', 'Carlos', 'Maya', 'Tariq', 'Ines', 'Paulo']
const GUESTS = ['Okafor', 'Lindqvist', 'Mehta', 'Tanaka', 'Moreau', 'Silva', 'Novak', 'Haddad', 'Keller', 'Reyes',
  'Osei', 'Brandt', 'Iyer', 'Costa', 'Walsh', 'Park', 'Rossi', 'Nair', 'Dubois', 'Aziz', 'Larsen', 'Chopra', 'Marin', 'Zhou',
  'Abbott', 'Bauer', 'Castro', 'Demir', 'Eriksen', 'Ferreira', 'Gupta', 'Hughes', 'Ito', 'Jensen', 'Khan', 'Laurent',
  'Mbeki', 'Nowak', 'Ortega', 'Petrov', 'Qureshi', 'Romano', 'Sato', 'Torres', 'Ueda', 'Varga', 'Weber', 'Yilmaz',
  'Andrade', 'Becker', 'Conti', 'Desai', 'Fischer', 'Gomez', 'Horvat', 'Jansen', 'Kaur', 'Lopez', 'Menon', 'Olsen']
const ASKS = ['Extra towels', 'Tap is leaking', 'Baby cot needed', 'Air conditioning too cold', 'More pillows',
  'Spill on the carpet', 'Iron and board', 'Light bulb is out', 'No hot water', 'Extra blanket']
const MORNING_CREW = 30
const SICK = [10, 21]

function build(): { plans: Plan[]; start: World } {
  const rnd = random(20270105)
  const between = (a: number, b: number) => Math.round(a + rnd() * (b - a))
  const bell = (mid: number, spread: number) => mid + spread * (rnd() + rnd() + rnd() - 1.5) * 1.15
  const shuffled = <T,>(list: T[]) => {
    for (let k = list.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1))
      ;[list[k], list[j]] = [list[j], list[k]]
    }
    return list
  }

  const total = FLOORS * PER_FLOOR
  const order = shuffled(Array.from({ length: total }, (_, i) => i))
  const closed = new Set(order.slice(0, 6))
  const emptyReady = order.slice(6, 54)
  const emptyDirty = order.slice(54, 66)
  const leaving = order.slice(66, 232)
  const lateOut = new Set(leaving.slice(0, 30))

  const plans: Plan[] = Array.from({ length: total }, (_, i) => {
    const floor = LOWEST + Math.floor(i / PER_FLOOR)
    const pos = i % PER_FLOOR
    const type: RoomType = floor >= 21 && (pos === 9 || pos === 10) ? 'Suite' : pos % 4 === 3 ? 'Twin' : 'King'
    return {
      i, floor, type, number: floor * 100 + pos + 1,
      minutes: type === 'Suite' ? between(48, 56) : between(30, 38),
      dueOut: null, leavesAt: null, quiet: false,
      closed: closed.has(i) ? ['Plumbing', 'New carpet', 'Window seal', 'Air conditioning'][i % 4] : null,
    }
  })
  for (const i of leaving) {
    plans[i].dueOut = lateOut.has(i) ? between(26, 35) * 30 : 11 * 60
    plans[i].leavesAt = lateOut.has(i)
      ? plans[i].dueOut! + between(-10, 10)
      : Math.min(11 * 60 + 20, Math.max(OPEN + 5, Math.round(bell(10 * 60, 85))))
  }

  // 170 arrivals. Most rooms waiting for a guest still have last night's guest in them at 7 AM.
  const arriving = [...emptyReady.slice(0, 36), ...emptyDirty.slice(0, 10), ...leaving.slice(2, 126)]
  const arrivals = new Map<number, Arrival>()
  arriving.forEach((i, k) => {
    const r = rnd()
    const eta = lateOut.has(i) ? plans[i].dueOut! + between(-20, 130) // the desk leaves a gap, but a thin one
      : r < 0.1 ? between(10 * 60 + 30, 12 * 60 + 30)
      : r < 0.34 ? between(12 * 60 + 30, 15 * 60)
      : r < 0.8 ? bell(16 * 60 + 40, 100) : between(18 * 60, 22 * 60)
    arrivals.set(i, {
      eta: Math.round(eta / 5) * 5, guest: GUESTS[k % GUESTS.length], vip: plans[i].type === 'Suite' || k % 23 === 0, here: false,
    })
  })

  const empty = new Set([...emptyReady, ...emptyDirty])
  const dirtyNow = new Set(emptyDirty)
  const out = new Set(leaving)
  const rooms: Room[] = plans.map((p) => {
    const stays = !p.closed && !empty.has(p.i) && !out.has(p.i)
    if (stays && rnd() < 0.03) p.quiet = true
    return {
      status: p.closed ? 'closed' : dirtyNow.has(p.i) ? 'dirty' : empty.has(p.i) ? 'ready' : 'guest',
      service: stays, cleaner: null, pin: null, since: OPEN, out: false, arrival: arrivals.get(p.i) ?? null, called: false,
    }
  })

  // Morning boards: each cleaner gets a run of neighbouring rooms with about the same minutes of work.
  const work = rooms.map((r, i) => r.service ? STAY_MINUTES : r.status === 'dirty' || plans[i].leavesAt ? plans[i].minutes : 0)
  const share = work.reduce((a, b) => a + b, 0) / MORNING_CREW
  const cleaners: Cleaner[] = CREW.map((name, id) => {
    const early = id < MORNING_CREW
    return {
      id, name, sick: SICK.includes(id), floor: early ? LOWEST : 1, room: null, freeAt: 0,
      breakAt: early ? 12 * 60 + (id % 3) * 30 : 18 * 60 + (id % 2) * 30,
      from: early ? 7 * 60 + 30 : 14 * 60, to: early ? HANDOVER : 22 * 60,
    }
  })
  let sum = 0
  work.forEach((minutes, i) => {
    if (!minutes) return
    const id = Math.min(MORNING_CREW - 1, Math.floor(sum / share))
    sum += minutes
    if (cleaners[id].floor === LOWEST) cleaners[id].floor = plans[i].floor
    if (!cleaners[id].sick) rooms[i].cleaner = id
  })

  // Guest requests through the day. Most are handled in minutes; every sixth one is missed for about an hour.
  const staying = plans.filter((p) => rooms[p.i].service).map((p) => p.i)
  const requests: GuestRequest[] = Array.from({ length: 66 }, (_, id) => {
    const at = between(OPEN + 10, 21 * 60)
    return { id, room: staying[Math.floor(rnd() * staying.length)], text: ASKS[id % ASKS.length], at, 
      doneAt: at + (id % 6 ? between(6, 16) : between(45, 70)), sent: false }
  }).sort((a, b) => a.at - b.at)

  return { plans, start: { t: OPEN, rooms, cleaners, requests, pins: 0 } }
}

const day = build()
export const plans = day.plans
export const start = day.start

// ---------- time ----------

export const copy = (w: World): World => ({
  ...w,
  rooms: w.rooms.map((r) => ({ ...r })),
  cleaners: w.cleaners.map((c) => ({ ...c })),
  requests: w.requests.map((r) => ({ ...r })),
})

export const onShift = (c: Cleaner, t: number) => !c.sick && t >= c.from && t < c.to

/** Minutes of cleaning this room still needs today, counting a guest who has yet to check out. */
export const workLeft = (w: World, i: number) => {
  const r = w.rooms[i]
  if (r.status === 'dirty' || (r.status === 'guest' && !r.out && plans[i].leavesAt)) return plans[i].minutes
  return r.service && !plans[i].quiet ? STAY_MINUTES : 0
}

/** Can this room be cleaned right now? */
const cleanable = (w: World, i: number) => {
  const r = w.rooms[i]
  return r.status === 'dirty' || (r.status === 'guest' && r.service && !plans[i].quiet && w.t >= 8 * 60 + 30)
}

export const unassigned = (w: World) =>
  w.rooms.flatMap((r, i) => (r.cleaner === null && workLeft(w, i) > 0 ? [i] : []))

/** Minutes of work on each cleaner's list, walking included. */
export function workloads(w: World): number[] {
  const load = w.cleaners.map((c) => (c.room !== null && w.rooms[c.room].status === 'cleaning' ? Math.max(0, c.freeAt - w.t) : 0))
  w.rooms.forEach((r, i) => { if (r.cleaner !== null && workLeft(w, i)) load[r.cleaner] += workLeft(w, i) + 4 })
  return load
}

/** Give each room to whoever has the most time to spare, preferring people a few floors away. */
export function spread(w: World, rooms: number[]) {
  const crew = w.cleaners.filter((c) => !c.sick && c.from <= w.t + 30 && c.to > w.t)
  const load = workloads(w)
  for (const i of rooms) {
    const cost = (c: Cleaner) => load[c.id] - (c.to - Math.max(w.t, c.from)) + 6 * Math.abs(c.floor - plans[i].floor)
    const c = crew.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    w.rooms[i].cleaner = c.id
    load[c.id] += workLeft(w, i) + 4
  }
}

/** Split rooms among a crew, in floor order. By default, every room nobody has. */
export function shareOut(w: World, crew: Cleaner[], loose = unassigned(w)) {
  loose.forEach((i, k) => { w.rooms[i].cleaner = crew[Math.floor((k / loose.length) * crew.length)].id })
}

/**
 * Move the hotel forward one minute, in place.
 * In a forecast, guests leave when they said they would, and nobody steps in to rescue forgotten rooms.
 */
function tick(w: World, forecast: boolean) {
  const t = ++w.t

  w.rooms.forEach((r, i) => {
    const p = plans[i]
    if (r.status === 'guest' && p.leavesAt !== null && !r.out && t >= (forecast ? p.dueOut! : p.leavesAt)) {
      Object.assign(r, { status: 'dirty', out: true, service: false, since: t })
    }
  })

  for (const c of w.cleaners) {
    if (c.room !== null && t >= c.freeAt) {
      const r = w.rooms[c.room]
      if (r.status === 'cleaning') Object.assign(r, { status: 'ready', since: t })
      Object.assign(r, { service: false, cleaner: null, pin: null })
      c.room = null
    }
    if (t === c.to) w.rooms.forEach((r, i) => { if (r.cleaner === c.id && c.room !== i) r.cleaner = r.pin = null })
  }
  if (t === HANDOVER) shareOut(w, w.cleaners.filter((c) => onShift(c, t)))
  if (t === RESCUE && !forecast) shareOut(w, w.cleaners.filter((c) => onShift(c, t)))

  // Work through each list: pinned rooms first, then plain room order (which is how a paper board is worked).
  const next = new Map<number, number>()
  w.rooms.forEach((r, i) => {
    if (r.cleaner === null || r.status === 'cleaning' || !cleanable(w, i)) return
    const best = next.get(r.cleaner)
    if (best === undefined || (r.pin ?? Infinity) < (w.rooms[best].pin ?? Infinity)) next.set(r.cleaner, i)
  })
  for (const c of w.cleaners) {
    if (c.room !== null || t < c.freeAt || !onShift(c, t)) continue
    if (c.breakAt !== null && t >= c.breakAt) {
      Object.assign(c, { breakAt: null, freeAt: t + BREAK_MINUTES })
      continue
    }
    const i = next.get(c.id)
    if (i === undefined) continue
    const r = w.rooms[i]
    c.freeAt = t + travel(c.floor, plans[i].floor) + (r.status === 'dirty' ? plans[i].minutes : STAY_MINUTES)
    c.room = i
    c.floor = plans[i].floor
    if (r.status === 'dirty') Object.assign(r, { status: 'cleaning', since: t })
  }

  for (const [i, r] of w.rooms.entries()) {
    if (!r.arrival || t < r.arrival.eta) continue
    if (r.status === 'ready') Object.assign(r, { status: 'guest', arrival: null, out: true, since: t })
    else if (!r.arrival.here) r.arrival = { ...r.arrival, here: true }
    // In real life the front desk gives up after an hour and finds another room.
    else if (!forecast && t - r.arrival.eta >= 60) {
      const spare = spareFor(w, i)
      if (spare !== null) moveGuest(w, i, spare)
    }
  }
}

/** The nearest clean, empty room of the same type that nobody is booked into. */
export function spareFor(w: World, i: number): number | null {
  const p = plans[i]
  let best: number | null = null
  w.rooms.forEach((r, j) => {
    if (r.status !== 'ready' || r.arrival || plans[j].type !== p.type) return
    if (best === null || Math.abs(plans[j].floor - p.floor) < Math.abs(plans[best].floor - p.floor)) best = j
  })
  return best
}

export const travel = (from: number, to: number) => 4 + Math.round(Math.abs(from - to) / 4)

export function advance(from: World, to: number): World {
  const w = copy(from)
  while (w.t < to) tick(w, false)
  return w
}

/** When will each room be ready if nothing changes? Runs the rest of the day and writes down the answer. */
export function forecast(from: World): number[] {
  const w = copy(from)
  const readyAt = w.rooms.map((r) => (r.status === 'ready' ? w.t : Infinity))
  const watching = new Set(w.rooms.flatMap((r, i) => (r.arrival && r.status !== 'ready' ? [i] : [])))
  while (watching.size && w.t < CLOSE + 30) {
    tick(w, true)
    for (const i of watching) {
      if (w.rooms[i].status === 'ready' || !w.rooms[i].arrival) {
        readyAt[i] = w.t
        watching.delete(i)
      }
    }
  }
  return readyAt
}

// ---------- what the manager can do (each changes the world in place) ----------

export function assign(w: World, i: number, cleaner: number | null) {
  Object.assign(w.rooms[i], { cleaner, pin: cleaner === null ? null : ++w.pins })
}

export function moveGuest(w: World, from: number, to: number) {
  const { arrival } = w.rooms[from]
  w.rooms[from].arrival = null
  w.rooms[to].arrival = arrival
  if (arrival?.here) Object.assign(w.rooms[to], { status: 'guest', arrival: null, out: true, since: w.t })
}

export function markReady(w: World, i: number) {
  for (const c of w.cleaners) if (c.room === i) Object.assign(c, { room: null, freeAt: w.t })
  Object.assign(w.rooms[i], { status: 'ready', service: false, cleaner: null, pin: null, since: w.t })
}

export function checkOut(w: World, i: number) {
  Object.assign(w.rooms[i], { status: 'dirty', out: true, service: false, since: w.t })
}

export function sendForRequest(w: World, id: number) {
  const q = w.requests.find((r) => r.id === id)
  if (q) Object.assign(q, { doneAt: w.t + REQUEST_MINUTES, sent: true })
}

/** "25 min" or "2h 05m". */
export const span = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}m`)

export const clock = (t: number) => {
  const h = Math.floor(t / 60)
  return `${h % 12 || 12}:${String(Math.round(t % 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
