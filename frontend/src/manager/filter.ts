import type { Alert } from './plan.ts'
import { plans, type World } from './sim.ts'

/** What the tower is showing. Rooms that don't match are dimmed, never hidden, so the building keeps its shape. */
export type Filter =
  | { by: 'act' | 'dirty' | 'ready' | 'guest' | 'closed' }
  | { by: 'floor'; floor: number }
  | { by: 'cleaner'; id: number }
  | { by: 'slot'; from: number }
  | { by: 'search'; text: string }

export const SLOT = 30

export const same = (a: Filter | null, b: Filter) => JSON.stringify(a) === JSON.stringify(b)

export function litRooms(alerts: Alert[]) {
  return new Set(alerts.filter((a) => a.kind !== 'unstaffed').flatMap((a) => a.rooms))
}

export function matches(f: Filter, w: World, lit: Set<number>): Set<number> {
  const test = tester(f, w, lit)
  return new Set(w.rooms.flatMap((_, i) => (test(i) ? [i] : [])))
}

function tester(f: Filter, w: World, lit: Set<number>): (i: number) => boolean {
  const at = (i: number) => w.rooms[i]
  switch (f.by) {
    case 'act': return (i) => lit.has(i)
    case 'dirty': return (i) => at(i).status === 'dirty' || at(i).status === 'cleaning'
    case 'ready': case 'guest': case 'closed': return (i) => at(i).status === f.by
    case 'floor': return (i) => plans[i].floor === f.floor
    case 'cleaner': return (i) => at(i).cleaner === f.id
    case 'slot': return (i) => {
      const eta = at(i).arrival?.eta
      return eta !== undefined && eta >= f.from && eta < f.from + SLOT
    }
    case 'search': return search(f.text, w, lit)
  }
}

const WORDS: Record<string, (w: World, i: number, lit: Set<number>) => boolean> = {
  dirty: (w, i) => w.rooms[i].status === 'dirty' || w.rooms[i].status === 'cleaning',
  cleaning: (w, i) => w.rooms[i].status === 'cleaning',
  ready: (w, i) => w.rooms[i].status === 'ready',
  empty: (w, i) => w.rooms[i].status !== 'guest' && w.rooms[i].status !== 'closed',
  occupied: (w, i) => w.rooms[i].status === 'guest',
  closed: (w, i) => w.rooms[i].status === 'closed',
  late: (_, i, lit) => lit.has(i),
  vip: (w, i) => !!w.rooms[i].arrival?.vip,
  arriving: (w, i) => !!w.rooms[i].arrival,
  unassigned: (w, i) => w.rooms[i].cleaner === null && (w.rooms[i].status === 'dirty' || w.rooms[i].service),
  suite: (_, i) => plans[i].type === 'Suite',
  twin: (_, i) => plans[i].type === 'Twin',
  king: (_, i) => plans[i].type === 'King',
}

/** "1412", "14", "joseph", "okafor" or words together, like "dirty unassigned floor 14". Every part must match. */
function search(text: string, w: World, lit: Set<number>) {
  const parts = text.toLowerCase().split(/[\s,]+/).filter((p) => p && p !== 'floor' && p !== 'room')
  const tests = parts.map((part): ((i: number) => boolean) => {
    if (/^\d{1,2}$/.test(part)) return (i) => plans[i].floor === Number(part)
    if (/^\d+$/.test(part)) return (i) => String(plans[i].number).startsWith(part)
    const word = Object.keys(WORDS).find((k) => k.startsWith(part) && part.length > 2)
    if (word) return (i) => WORDS[word](w, i, lit)
    return (i) => {
      const r = w.rooms[i]
      return (r.cleaner !== null && w.cleaners[r.cleaner].name.toLowerCase().startsWith(part))
        || !!r.arrival?.guest.toLowerCase().startsWith(part)
    }
  })
  return (i: number) => tests.every((t) => t(i))
}
