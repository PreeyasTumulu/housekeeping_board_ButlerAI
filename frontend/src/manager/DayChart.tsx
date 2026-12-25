import { useMemo } from 'react'
import { SLOT } from './filter.ts'
import { CLOSE, clock, OPEN, start, type World } from './sim.ts'

type Fate = 'in' | 'ready' | 'track' | 'late'
const FATES: [Fate, string][] = [['late', 'Room late'], ['track', 'Still to clean, on time'], ['ready', 'Room ready'], ['in', 'Checked in']]
const SLOTS = Array.from({ length: (CLOSE - OPEN) / SLOT }, (_, k) => OPEN + k * SLOT)
const hour = (t: number) => `${(t / 60) % 12 || 12} ${t < 720 ? 'AM' : 'PM'}`

// Who was expected today, from the plan at the start of the day. A guest who moves room keeps their slot.
const DUE = SLOTS.map((from) => start.rooms.filter((r) => r.arrival && r.arrival.eta >= from && r.arrival.eta < from + SLOT).length)

const MOST = Math.max(...DUE)

/** The rest of the day at a glance: one block per arriving guest, coloured like the rooms. Drag to move through time. */
export function DayChart({ world, readyAt, slot, onSlot, onTime }: {
  world: World
  readyAt: number[]
  slot: number | null
  onSlot: (from: number) => void
  onTime: (t: number) => void
}) {
  const columns = useMemo(() => SLOTS.map((from, k) => {
    const n: Record<Fate, number> = { in: 0, ready: 0, track: 0, late: 0 }
    world.rooms.forEach((r, i) => {
      if (!r.arrival || r.arrival.eta < from || r.arrival.eta >= from + SLOT) return
      n[r.status === 'ready' ? 'ready' : readyAt[i] > r.arrival.eta ? 'late' : 'track']++
    })
    n.in = DUE[k] - n.ready - n.track - n.late
    return n
  }), [world, readyAt])

  return (
    <section aria-label="Arrivals today" className="day">
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-xs text-fog">
        <h2 className="text-sm font-medium text-cream">Arrivals today, one block per guest</h2>
        {FATES.map(([f, name]) => <span key={f} className="flex items-center gap-1.5"><i className="unit" data-f={f} />{name}</span>)}
      </div>
      <div className="relative">
        <div className="slots" style={{ ['--most' as string]: MOST }}>
          {SLOTS.map((from, k) => {
            const n = columns[k]
            const text = `${clock(from)}: ${DUE[k]} due${n.late ? `, ${n.late} late` : ''}${n.track ? `, ${n.track} still to clean` : ''}${n.ready ? `, ${n.ready} ready` : ''}`
            return (
              <button key={from} aria-pressed={slot === from} aria-label={`Show rooms for arrivals at ${text}`} title={text}
                disabled={!DUE[k]} onClick={() => onSlot(from)}>
                {FATES.flatMap(([f]) => Array.from({ length: n[f] }, (_, j) => <i key={f + j} className="unit" data-f={f} />))}
              </button>
            )
          })}
        </div>
        <div className="now" style={{ left: `${((world.t - OPEN) / (CLOSE - OPEN)) * 100}%` }} aria-hidden="true" />
      </div>
      <input type="range" className="scrub" aria-label="Time of day" aria-valuetext={clock(world.t)}
        min={OPEN} max={CLOSE} step={5} value={world.t} onChange={(e) => onTime(Number(e.target.value))} />
      <div className="ticks num" aria-hidden="true">
        {[7, 9, 11, 13, 15, 17, 19, 21, 23].map((h) => <span key={h} style={{ left: `${((h * 60 - OPEN) / (CLOSE - OPEN)) * 100}%` }}>{hour(h * 60)}</span>)}
      </div>
    </section>
  )
}
