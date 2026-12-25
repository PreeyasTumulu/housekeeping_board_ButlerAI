import { useEffect, useRef, useState, type ReactNode } from 'react'
import { btn } from '../components/ui'
import { cleanersFor, type Alert } from './plan.ts'
import { LOOK } from './Tower.tsx'
import { assign, checkOut, clock, markReady, plans, workLeft, type World } from './sim.ts'

type Change = (text: string, apply: (w: World) => void) => void

/** Everything about one room and everything you can do to it. The best action comes first. */
export function RoomDetails({ world, i, readyAt, alert, change, onDone }: {
  world: World; i: number; readyAt: number; alert?: Alert; change: Change; onDone: () => void
}) {
  const p = plans[i]
  const r = world.rooms[i]
  const run: Change = (text, apply) => { change(text, apply); onDone() }
  const canAssign = workLeft(world, i) > 0 && r.status !== 'cleaning'
  const options = canAssign ? cleanersFor(world, i).filter((o) => !alert?.fixes.some((f) => f.label === `Send ${o.cleaner.name}`)).slice(0, 4) : []
  const best = alert?.fixes[0]
  const current = r.cleaner !== null ? world.cleaners[r.cleaner] : null

  const facts: [string, ReactNode][] = []
  if (r.arrival && !alert) facts.push(['Guest', <>{r.arrival.guest}{r.arrival.vip && <span className="vip ml-2">VIP</span>}</>], [r.arrival.here ? 'Waiting since' : 'Due', clock(r.arrival.eta)])
  if (r.arrival && r.status !== 'ready') facts.push(['Ready on this plan', readyAt === Infinity ? 'No finish time' : clock(readyAt)])
  if (r.status === 'guest' && !r.out && p.dueOut) facts.push(['Checks out', clock(p.dueOut)])
  if (r.service) facts.push(['Daily clean', p.quiet ? 'Do not disturb' : 'Still to do'])
  if (workLeft(world, i) || current) facts.push(['Cleaner', current ? current.name : 'Nobody'])

  return (
    <>
      <p className="flex items-baseline gap-2.5">
        <span className="num text-[28px] leading-8">{p.number}</span>
        <span className="text-sm text-muted">{p.type}, {p.closed ? `closed for ${p.closed.toLowerCase()}` : LOOK[r.status]}</span>
      </p>
      {alert && <p className="mt-2 bg-lit px-2.5 py-1.5 text-sm leading-5 font-medium text-ink">{alert.title}. {alert.why}.</p>}
      {facts.length > 0 && (
        <dl className="my-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm leading-5">
          {facts.map(([k, v]) => [<dt key={k} className="text-muted">{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}
        </dl>
      )}
      <div className="grid gap-2">
        {best && (
          <button data-first className={`${btn.primary} !h-auto py-2 leading-5`} onClick={() => run(`${best.label}: done`, best.apply)}>
            {best.label}<span className="block text-xs font-normal opacity-85">{best.result}</span>
          </button>
        )}
        {alert?.fixes.slice(1).map((f) => (
          <button key={f.label} className={`${btn.secondary} py-1.5`} onClick={() => run(`${f.label}: done`, f.apply)}>
            {f.label}<span className="block text-xs font-normal opacity-85">{f.result}</span>
          </button>
        ))}
        {options.length > 0 && (
          <div>
            <p className="mt-1 mb-1.5 text-sm text-muted">{best ? 'Or send someone else' : 'Send now'}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {options.map((o, k) => (
                <button key={o.cleaner.id} data-first={!best && k === 0 ? '' : undefined} className={`${btn.chip} !px-2.5 py-1 text-left leading-4`}
                  aria-pressed={r.cleaner === o.cleaner.id && r.pin !== null}
                  onClick={() => run(`${o.cleaner.name} goes to ${p.number} next`, (w) => assign(w, i, o.cleaner.id))}>
                  {o.cleaner.name}<span className="block text-xs opacity-75">Done {clock(o.readyAt)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {(r.status === 'dirty' || r.status === 'cleaning') && (
          <button className={btn.secondary} onClick={() => run(`${p.number} marked ready`, (w) => markReady(w, i))}>Mark ready</button>
        )}
        {r.status === 'guest' && !r.out && p.dueOut && (
          <button className={btn.secondary} onClick={() => run(`${p.number} checked out`, (w) => checkOut(w, i))}>Check out</button>
        )}
        {r.status === 'ready' && <p className="text-sm text-muted">{r.arrival ? 'Clean and waiting for its guest.' : 'Clean, empty and not booked. Any guest can move here.'}</p>}
        {r.status === 'guest' && r.out && !r.service && <p className="text-sm text-muted">Checked in today. Nothing to do.</p>}
      </div>
    </>
  )
}

/** A small card beside the room you clicked. The building stays visible and usable around it. */
export function RoomCard({ anchor, label, onClose, children }: {
  anchor: DOMRect; label: string; onClose: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(anchor.top - 40)
  useEffect(() => {
    const el = ref.current!
    setTop(Math.max(12, Math.min(anchor.top - 40, innerHeight - el.offsetHeight - 12)))
    el.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => { if (!el.contains(e.target as Node) && !(e.target as Element).closest('[data-i]')) onClose() }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [anchor, onClose])
  const right = anchor.right + 300 < innerWidth
  return (
    <div ref={ref} role="dialog" aria-label={label} className="card" style={{ top, left: right ? anchor.right + 10 : anchor.left - 290 }}>
      {children}
    </div>
  )
}
