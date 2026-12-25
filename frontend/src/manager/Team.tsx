import { useMemo } from 'react'
import { clock, onShift, plans, span, workloads, type World } from './sim.ts'

/** Everyone on shift, with the work on their list against the time they have left. Pick a name to see their rooms. */
export function Team({ world, on, onPick }: { world: World; on: number | null; onPick: (id: number) => void }) {
  const crew = useMemo(() => {
    const { t } = world
    const load = workloads(world)
    return world.cleaners
      .filter((c) => onShift(c, t) || (!c.sick && t < c.from && c.from - t <= 60))
      .map((c) => {
        const work = load[c.id]
        const left = c.to - Math.max(t, c.from)
        const now = t < c.from ? `Starts ${clock(c.from)}`
          : c.room !== null ? `${plans[c.room].number}`
          : t < c.freeAt ? 'On break' : 'Free'
        return { c, work, left, now, over: work > left + 15 }
      })
      .sort((a, b) => Number(b.now === 'Free') - Number(a.now === 'Free') || b.work / b.left - a.work / a.left)
  }, [world])
  const free = crew.filter((x) => x.now === 'Free').length
  const over = crew.filter((x) => x.over).length
  const sick = world.t < 16 * 60 ? world.cleaners.filter((c) => c.sick).length : 0

  return (
    <section aria-label="Cleaners" className="team">
      <h2 className="font-semibold">{crew.length} cleaners</h2>
      <p className="mb-2 text-sm leading-5 text-muted">
        {[free ? `${free} free` : 'Nobody free', over && `${over} with more work than time`, sick && `${sick} off sick`].filter(Boolean).join(', ')}
      </p>
      <ul>
        {crew.map(({ c, work, left, now, over }) => (
          <li key={c.id}>
            <button aria-pressed={on === c.id} onClick={() => onPick(c.id)}
              aria-label={`${c.name}, ${now === 'Free' ? 'free' : now}, ${span(work)} of work, ${span(left)} left on shift. Show their rooms`}>
              <span className="truncate font-medium">{c.name}</span>
              <span className={`text-right ${/^\d/.test(now) ? 'num' : 'whitespace-nowrap'}`}>{now}</span>
              <span className="bar" data-over={over || undefined}><i style={{ width: `${Math.min(100, (work / left) * 100)}%` }} /></span>
              <span className="text-right text-xs text-muted">{work ? span(work) : 'No rooms'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-4 text-muted">The bar is work on their list against time left on shift. A red bar will not fit.</p>
    </section>
  )
}
