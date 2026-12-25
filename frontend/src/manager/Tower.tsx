import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { blocker } from './plan.ts'
import { clock, FLOORS, LOWEST, PER_FLOOR, plans, workLeft, type World } from './sim.ts'

const FLOOR_LIST = Array.from({ length: FLOORS }, (_, k) => LOWEST + FLOORS - 1 - k) // top floor first
const indexOf = (floor: number, pos: number) => (floor - LOWEST) * PER_FLOOR + pos

type CellProps = {
  i: number; look: string; lit: boolean; wait: boolean; loose: boolean; service: boolean
  done: number; dim: boolean; picked: boolean; point: boolean; tab: boolean; label: string
}

/** One window. Only plain values as props, so a minute passing redraws the few rooms that changed. */
const Cell = memo(function Cell({ i, look, done, tab, label, ...flags }: CellProps) {
  const on = Object.entries(flags).filter(([, v]) => v).map(([k]) => k).join(' ')
  return (
    <button data-i={i} data-look={look} className={`cell ${on}`} tabIndex={tab ? 0 : -1} aria-label={label}
      style={look === 'cleaning' ? { ['--done' as string]: `${done}%` } : undefined}>
      {flags.lit && <span className="num" aria-hidden="true">{plans[i].number}</span>}
    </button>
  )
})

export const LOOK: Record<string, string> = {
  guest: 'guest in room', dirty: 'needs cleaning', cleaning: 'being cleaned', ready: 'ready', closed: 'closed',
}

export function describe(w: World, i: number): string[] {
  const r = w.rooms[i]
  const lines = [r.status === 'closed' ? `Closed, ${plans[i].closed!.toLowerCase()}` : LOOK[r.status].replace(/^./, (c) => c.toUpperCase())]
  if (r.arrival) lines.push(r.arrival.here ? `${r.arrival.guest} is in the lobby` : `${r.arrival.guest} due ${clock(r.arrival.eta)}`)
  if (workLeft(w, i) || r.status === 'cleaning') lines.push(r.service ? `Daily clean to do, ${r.cleaner === null ? 'nobody assigned' : w.cleaners[r.cleaner].name}` : blocker(w, i))
  return lines
}

export function Tower({ world, lit, loose, shown, picked, point, open, onOpen, onPick, onFloor, floorOn }: {
  world: World
  lit: Set<number>
  loose: Set<number>
  shown: Set<number> | null
  picked: Set<number>
  point: Set<number>
  open: number | null
  onOpen: (i: number, el: HTMLElement) => void
  onPick: (rooms: Set<number>) => void
  onFloor: (floor: number) => void
  floorOn: number | null
}) {
  const [focus, setFocus] = useState(indexOf(LOWEST + FLOORS - 1, 0))
  const [tip, setTip] = useState<{ i: number; x: number; y: number; below: boolean } | null>(null)
  const drag = useRef<{ from: number; moved: boolean } | null>(null)
  const box = useRef<HTMLDivElement>(null)

  const left = useMemo(() => {
    const n = new Map<number, number>()
    world.rooms.forEach((_, i) => { if (workLeft(world, i)) n.set(plans[i].floor, (n.get(plans[i].floor) ?? 0) + 1) })
    return n
  }, [world])

  const cellAt = (e: { target: EventTarget }) => (e.target as HTMLElement).closest<HTMLElement>('[data-i]')

  const over = (e: PointerEvent) => {
    const el = cellAt(e)
    if (!el || e.pointerType !== 'mouse') return setTip(null)
    const i = Number(el.dataset.i)
    if (drag.current && e.buttons === 1) {
      if (i !== drag.current.from) drag.current.moved = true
      if (drag.current.moved) onPick(block(drag.current.from, i))
      return setTip(null)
    }
    showTip(el, i)
  }
  const showTip = (el: HTMLElement, i: number) => {
    const r = el.getBoundingClientRect()
    const below = r.top < 170
    setTip({ i, x: Math.min(innerWidth - 130, Math.max(130, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below })
  }

  const keys = (e: KeyboardEvent) => {
    const el = cellAt(e)
    if (!el) return
    const i = Number(el.dataset.i)
    const pos = i % PER_FLOOR
    const next = {
      ArrowLeft: pos > 0 ? i - 1 : i, ArrowRight: pos < PER_FLOOR - 1 ? i + 1 : i,
      ArrowUp: i + PER_FLOOR, ArrowDown: i - PER_FLOOR, Home: i - pos, End: i - pos + PER_FLOOR - 1,
    }[e.key]
    if (next === undefined || !world.rooms[next]) return
    e.preventDefault()
    setFocus(next)
    const target = box.current?.querySelector<HTMLElement>(`[data-i="${next}"]`)
    target?.focus()
    if (target) showTip(target, next)
  }

  return (
    <div ref={box} className="tower" onPointerOver={over} onPointerLeave={() => setTip(null)} onKeyDown={keys}
      onBlur={() => setTip(null)}
      onPointerDown={(e) => {
        const el = cellAt(e)
        if (el && e.pointerType === 'mouse' && e.button === 0) drag.current = { from: Number(el.dataset.i), moved: false }
      }}
      onClick={(e) => {
        const moved = drag.current?.moved
        drag.current = null
        const el = cellAt(e)
        if (!el || moved) return
        setTip(null)
        setFocus(Number(el.dataset.i))
        onOpen(Number(el.dataset.i), el)
      }}>
      <div className="floor head num" aria-hidden="true">
        <span />
        {Array.from({ length: PER_FLOOR }, (_, p) => <span key={p} className={p === PER_FLOOR / 2 ? 'wing' : ''}>{String(p + 1).padStart(2, '0')}</span>)}
        <span className="todo font-sans">To do</span>
      </div>
      {FLOOR_LIST.map((floor) => (
        <div key={floor} className="floor" role="group" aria-label={`Floor ${floor}`}>
          <button className="name num" aria-pressed={floorOn === floor} aria-label={`Show floor ${floor}`} onClick={() => onFloor(floor)}>{floor}</button>
          {Array.from({ length: PER_FLOOR }, (_, pos) => {
            const i = indexOf(floor, pos)
            const r = world.rooms[i]
            const cleaner = r.status === 'cleaning' && r.cleaner !== null ? world.cleaners[r.cleaner] : null
            const done = cleaner ? Math.round(100 * Math.min(1, Math.max(0.12, 1 - (cleaner.freeAt - world.t) / plans[i].minutes))) : 0
            return (
              <Cell key={i} i={i} look={r.status} done={done} lit={lit.has(i)} wait={!!r.arrival?.here} loose={loose.has(i)}
                service={r.status === 'guest' && r.service && !plans[i].quiet} dim={!!shown && !shown.has(i)}
                picked={picked.has(i) || open === i} point={point.has(i)} tab={focus === i}
                label={`Room ${plans[i].number}. ${describe(world, i).join('. ')}`} />
            )
          })}
          <span className="todo num" title="Rooms left to clean on this floor">{left.get(floor) ?? 0}</span>
        </div>
      ))}
      {tip && open === null && (
        <div className="tip" style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }} aria-hidden="true">
          <b className="num">{plans[tip.i].number}</b> {plans[tip.i].type}
          {describe(world, tip.i).map((line) => <span key={line}>{line}</span>)}
        </div>
      )}
    </div>
  )
}

/** All rooms in the rectangle between two rooms. */
function block(a: number, b: number) {
  const [f1, f2] = [plans[a].floor, plans[b].floor].sort((x, y) => x - y)
  const [p1, p2] = [a % PER_FLOOR, b % PER_FLOOR].sort((x, y) => x - y)
  const rooms = new Set<number>()
  for (let f = f1; f <= f2; f++) for (let p = p1; p <= p2; p++) rooms.add(indexOf(f, p))
  return rooms
}
