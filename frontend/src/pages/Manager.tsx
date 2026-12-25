import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { btn, Sheet, SheetBody, SheetHeader } from '../components/ui'
import { DayChart } from '../manager/DayChart'
import { DoNext } from '../manager/DoNext'
import { litRooms, matches, same, type Filter } from '../manager/filter'
import { fixAll, headline, type Alert, type Fix } from '../manager/plan'
import { RoomCard, RoomDetails } from '../manager/RoomCard'
import { clock, FLOORS, PER_FLOOR, plans, spread, workLeft } from '../manager/sim'
import { Team } from '../manager/Team'
import { Tower } from '../manager/Tower'
import { useHotel } from '../manager/useHotel'
import '../manager/manager.css'

const MOMENTS = [
  { t: 7 * 60, hash: '#7am', time: '7 AM', job: 'Plan the day' },
  { t: 11 * 60, hash: '#11am', time: '11 AM', job: 'Turn rooms' },
  { t: 17 * 60, hash: '#5pm', time: '5 PM', job: 'Last arrivals' },
]
const LEGEND: { by: 'act' | 'dirty' | 'ready' | 'guest' | 'closed'; name: string }[] = [
  { by: 'act', name: 'Act now' },
  { by: 'dirty', name: 'Needs cleaning' },
  { by: 'ready', name: 'Ready' },
  { by: 'guest', name: 'Guest in room' },
  { by: 'closed', name: 'Closed' },
]
const NONE = new Set<number>()
const wide = () => matchMedia('(min-width: 900px)').matches
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** One screen for one manager and 500 rooms: what to fix first, where it is, and who can do it. */
export function Manager({ home = '/' }: { home?: string | null }) {
  const hotel = useHotel(MOMENTS.find((m) => m.hash === location.hash)?.t ?? 11 * 60)
  const { world, readyAt, alerts, note, change } = hotel
  const [filter, setFilter] = useState<Filter | null>(null)
  const [picked, setPicked] = useState<Set<number>>(NONE)
  const [point, setPoint] = useState<Set<number>>(NONE)
  const [open, setOpen] = useState<{ i: number; rect: DOMRect } | null>(null)
  const [floorSheet, setFloorSheet] = useState<{ floor: number; room: number | null } | null>(null)
  const [all, setAll] = useState(false)
  const find = useRef<HTMLInputElement>(null)

  const lit = useMemo(() => litRooms(alerts), [alerts])
  const loose = useMemo(() => new Set(alerts.filter((a) => a.kind === 'unstaffed').flatMap((a) => a.rooms)), [alerts])
  const shown = useMemo(() => (filter ? matches(filter, world, lit) : null), [filter, world, lit])
  const counts = useMemo(() => {
    const n = (s: string) => world.rooms.filter((r) => r.status === s).length
    return { act: lit.size, dirty: n('dirty') + n('cleaning'), ready: n('ready'), guest: n('guest'), closed: n('closed') }
  }, [world, lit])

  const toggle = (f: Filter) => setFilter((now) => (same(now, f) ? null : f))
  const alertFor = (i: number) => alerts.find((a) => a.kind !== 'unstaffed' && a.kind !== 'quiet' && a.rooms.includes(i))
  const close = useCallback(() => {
    setOpen((o) => {
      if (o) document.querySelector<HTMLElement>(`.tower [data-i="${o.i}"]`)?.focus({ preventScroll: true })
      return null
    })
  }, [])

  const openRoom = (i: number, el?: HTMLElement) => {
    setPicked(NONE)
    if (!wide()) return setFloorSheet({ floor: plans[i].floor, room: el ? null : i })
    const cell = el ?? document.querySelector<HTMLElement>(`.tower [data-i="${i}"]`)
    if (cell) setOpen({ i, rect: cell.getBoundingClientRect() })
  }
  const openAlert = (a: Alert) => {
    if (a.rooms.length === 1) return openRoom(a.rooms[0])
    setPicked(new Set(a.rooms))
  }
  const fix = (a: Alert, f: Fix) => {
    setPoint(NONE)
    change(a.rooms.length === 1 ? `${plans[a.rooms[0]].number}: ${f.label.toLowerCase().replace(/^send (\w)/, (_, c) => `send ${c.toUpperCase()}`)}` : `${f.label}: done`, f.apply)
  }

  const fixable = alerts.filter((a) => a.fixes.length)
  const plan = useMemo(() => {
    const n = (word: string) => fixable.filter((a) => a.fixes[0].label.startsWith(word)).length
    const shared = fixable.filter((a) => a.kind === 'unstaffed').reduce((s, a) => s + a.rooms.length, 0)
    return [
      n('Move') && `move ${plural(n('Move'), 'guest')} to clean rooms`,
      n('Send') && `send ${plural(n('Send'), 'cleaner')}`,
      shared && `share out ${shared} rooms`,
      n('Have') && 'have quiet rooms called',
    ].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts])

  // "/" to search, Esc to clear, Ctrl or Cmd + Z to undo.
  const { undo, goto } = hotel
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range'
      if (e.key === '/' && !typing) { e.preventDefault(); find.current?.focus() }
      if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !typing) { e.preventDefault(); undo() }
      if (e.key === 'Escape') { close(); setPicked(NONE); setFilter(null) }
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [undo, close])

  const travel = useCallback((t: number) => { setOpen(null); setPicked(NONE); goto(t) }, [goto])

  const { t } = world
  const due = world.rooms.filter((r) => r.arrival && !r.arrival.here)
  const waiting = world.rooms.flatMap((r, i) => (r.arrival?.here ? [i] : []))
  const nextHour = due.filter((r) => r.arrival!.eta < t + 60).length
  const checkouts = world.rooms.filter((r, i) => r.status === 'guest' && !r.out && plans[i].leavesAt).length
  const selected = [...picked].filter((i) => workLeft(world, i) > 0 && world.rooms[i].status !== 'cleaning')

  const share = () => {
    change(`${plural(selected.length, 'room')} shared out`, (w) => spread(w, selected))
    setPicked(NONE)
  }

  return (
    <div className="house">
      <header className="top">
        <a href={home ?? undefined} className="text-sm font-medium tracking-[0.2em] whitespace-nowrap text-forest uppercase">Butler</a>
        <div role="group" aria-label="Time of day" className="moments">
          {MOMENTS.map((m) => (
            <button key={m.t} aria-pressed={t === m.t} onClick={() => travel(m.t)}>
              {m.time}<span className="job"> {m.job}</span>
            </button>
          ))}
        </div>
        <span className="num clock" aria-label="Hotel time">{clock(t)}</span>
        <button className="play" onClick={hotel.play} aria-label={hotel.playing ? 'Pause the day' : 'Play the day'}>
          <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden="true"><path d={hotel.playing ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 2.5v11l9-5.5z'} /></svg>
          <span className="job">{hotel.playing ? 'Pause' : 'Play'}</span>
        </button>
        <span className="sample">Sample hotel, {FLOORS * PER_FLOOR} rooms</span>
        <label className="find">
          <span className="sr-only">Find rooms</span>
          <input ref={find} id="find" type="search" autoComplete="off" spellCheck={false} placeholder="Find a room, floor, cleaner or guest"
            value={filter?.by === 'search' ? filter.text : ''}
            onChange={(e) => setFilter(e.target.value.trim() ? { by: 'search', text: e.target.value } : null)}
            onKeyDown={(e) => { if (e.key === 'Enter' && shown?.size === 1) openRoom([...shown][0]) }} />
          <kbd aria-hidden="true">/</kbd>
        </label>
      </header>

      <main className="layout">
        <section className="todo-pane" aria-label="Do next">
          <h1 aria-live="polite">{headline(world, alerts)}</h1>
          <p className="mt-1.5 text-sm leading-5 text-muted">
            {plural(counts.dirty, 'room')} to clean, {plural(checkouts, 'checkout')} and {plural(due.length, 'arrival')} still to come.
          </p>
          {fixable.length > 1 && (
            <div className="mt-3 mb-4">
              <button className={btn.primary} onClick={() => { setPoint(NONE); change(`Fixed ${fixable.length} problems`, fixAll) }}>Fix all {fixable.length}</button>
              <p className="mt-1.5 text-xs leading-4 text-muted">{plan}. You can undo this.</p>
            </div>
          )}
          {fixable.length <= 1 && <div className="h-4" />}
          <DoNext alerts={all || wide() ? alerts : alerts.slice(0, 4)} onFix={fix} onOpen={openAlert} onPoint={(rooms) => setPoint(new Set(rooms))} />
          {!all && alerts.length > 4 && <button className={`${btn.text} md:hidden`} onClick={() => setAll(true)}>Show all {alerts.length}</button>}
        </section>

        <section className="building" aria-label="The hotel, floor by floor">
          <div className="legend" role="group" aria-label="Show rooms by state">
            {LEGEND.map(({ by, name }) => (
              <button key={by} aria-pressed={filter?.by === by} onClick={() => toggle({ by })}>
                <i className="swatch" data-look={by} aria-hidden="true" />
                <b className="num">{counts[by]}</b> {name}
              </button>
            ))}
          </div>
          <div className="shown">
            <p role="status">
              {shown ? <>{plural(shown.size, 'room')} shown <button onClick={() => setFilter(null)}>Show all</button></> : <>Each square is a room. <span className="md:hidden">Tap a floor to open it.</span><span className="max-md:hidden">Click one, or drag across several.</span></>}
            </p>
            <p className="marks" aria-hidden="true">
              <span><i className="swatch" data-look="cleaning" /> Being cleaned</span>
              <span><i className="swatch" data-look="guest" data-service="" /> Daily clean due</span>
              {loose.size > 0 && <span><i className="swatch loose" data-look="guest" /> No cleaner</span>}
            </p>
          </div>

          <Tower world={world} lit={lit} loose={loose} shown={shown} picked={picked} point={point} open={open?.i ?? null}
            onOpen={openRoom} onPick={(rooms) => { setOpen(null); setPicked(rooms) }}
            onFloor={(floor) => (wide() ? toggle({ by: 'floor', floor }) : setFloorSheet({ floor, room: null }))}
            floorOn={filter?.by === 'floor' ? filter.floor : null} />

          <div className="lobby">
            {picked.size > 0 ? (
              <>
                <span className="font-medium">{plural(picked.size, 'room')} selected, {selected.length} to clean</span>
                {selected.length > 0 && <button className="act" onClick={share}>Share between cleaners with time</button>}
                <button onClick={() => setPicked(NONE)}>Clear</button>
              </>
            ) : (
              <>
                <span className="font-medium">Lobby</span>
                {waiting.map((i) => (
                  <button key={i} className="guest" onClick={() => openRoom(i)} onPointerEnter={() => setPoint(new Set([i]))} onPointerLeave={() => setPoint(NONE)}
                    aria-label={`${world.rooms[i].arrival!.guest} is waiting for room ${plans[i].number}`}>{world.rooms[i].arrival!.guest}</button>
                ))}
                <span className="text-fog">{waiting.length ? 'waiting' : 'Nobody waiting'}, {nextHour} due in the next hour</span>
              </>
            )}
          </div>

          <DayChart world={world} readyAt={readyAt} slot={filter?.by === 'slot' ? filter.from : null}
            onSlot={(from) => toggle({ by: 'slot', from })} onTime={travel} />
        </section>

        <Team world={world} on={filter?.by === 'cleaner' ? filter.id : null} onPick={(id) => toggle({ by: 'cleaner', id })} />
      </main>

      {open && (
        <RoomCard anchor={open.rect} label={`Room ${plans[open.i].number}`} onClose={close}>
          <RoomDetails world={world} i={open.i} readyAt={readyAt[open.i]} alert={alertFor(open.i)} change={change} onDone={close} />
        </RoomCard>
      )}

      {/* Phone: rooms in the building are too small to tap, so a tap opens the whole floor with big buttons. */}
      <Sheet open={!!floorSheet} onClose={() => setFloorSheet(null)} label={floorSheet ? `Floor ${floorSheet.floor}` : 'Floor'}>
        {floorSheet && (
          <>
            <SheetHeader onClose={() => setFloorSheet(null)}>
              <h2 className="text-[22px] leading-7 font-semibold">Floor {floorSheet.floor}</h2>
            </SheetHeader>
            <SheetBody>
              <div className="rooms">
                {plans.filter((p) => p.floor === floorSheet.floor).map(({ i, number }) => (
                  <button key={i} className={`cell ${lit.has(i) ? 'lit' : ''} ${floorSheet.room === i ? 'picked' : ''}`} data-look={world.rooms[i].status}
                    aria-pressed={floorSheet.room === i} onClick={() => setFloorSheet({ ...floorSheet, room: i })}>
                    <span className="num">{number}</span>
                  </button>
                ))}
              </div>
              {floorSheet.room !== null ? (
                <RoomDetails world={world} i={floorSheet.room} readyAt={readyAt[floorSheet.room]} alert={alertFor(floorSheet.room)}
                  change={change} onDone={() => setFloorSheet(null)} />
              ) : <p className="text-muted">Tap a room to see it and act on it.</p>}
            </SheetBody>
          </>
        )}
      </Sheet>

      {note && (
        <div className="undo" role="status" key={note.id}>
          {note.text}
          {note.undoable && <button onClick={hotel.undo}>Undo</button>}
        </div>
      )}
    </div>
  )
}

