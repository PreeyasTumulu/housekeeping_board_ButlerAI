import { btn } from '../components/ui'
import type { Alert, Fix } from './plan.ts'
import { plans } from './sim.ts'

/** The to-do list. Each row says what is wrong, why, and has the fix on it: one click. */
export function DoNext({ alerts, onFix, onOpen, onPoint }: {
  alerts: Alert[]
  onFix: (a: Alert, f: Fix) => void
  onOpen: (a: Alert) => void
  onPoint: (rooms: number[]) => void
}) {
  if (!alerts.length) {
    return <p className="border-t border-border py-6 text-muted">Nothing to do right now. New problems appear here as soon as the forecast sees them.</p>
  }
  return (
    <ul className="border-t border-border" onPointerLeave={() => onPoint([])}>
      {alerts.map((a) => {
        const [fix] = a.fixes
        const group = a.rooms.length > 1
        const floors = [...new Set(a.rooms.map((i) => plans[i].floor))]
        const place = group ? (floors.length > 2 ? `${floors.length} floors` : `Floor ${floors[0]}`) : `${plans[a.rooms[0]].number}`
        return (
          <li key={a.id} className="next" data-kind={a.kind} onPointerEnter={() => onPoint(a.rooms)}>
            <button className="where" onClick={() => onOpen(a)} aria-label={`${place}: ${a.title}. ${a.why}. Show details`}>
              <span className={group ? 'text-sm leading-7 font-medium' : 'num text-[22px] leading-7'}>{place}</span>
            </button>
            <div className="min-w-0">
              <p className="leading-5 font-medium">{a.vip && <span className="vip mr-1.5">VIP</span>}{a.title}</p>
              <p className="text-sm leading-5 text-muted">{a.why}</p>
            </div>
            {fix ? (
              <div className="fix">
                <button className={btn.secondary} onClick={() => onFix(a, fix)}>{fix.label}</button>
                <p className="text-xs leading-4 text-muted">{fix.result}</p>
              </div>
            ) : <p className="fix text-xs leading-4 text-muted">Nearly there, no faster option</p>}
          </li>
        )
      })}
    </ul>
  )
}
