import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { findAlerts } from './plan.ts'
import { advance, CLOSE, copy, forecast, OPEN, start, type World } from './sim.ts'

type State = {
  world: World
  frames: World[] // checkpoints of this day so far, oldest first
  undo: Pick<State, 'world' | 'frames'>[]
  note: { id: number; text: string; undoable: boolean } | null
}
type Action =
  | { do: 'goto'; t: number }
  | { do: 'step' }
  | { do: 'change'; text: string; apply: (w: World) => void }
  | { do: 'undo' }
  | { do: 'dismiss' }

/**
 * Go to a time on the current day. Going back shows the hotel as it was; going forward plays out
 * whatever has been decided so far, so a fix made at 11 AM can be checked at 5 PM.
 */
function travelTo(s: State, t: number): State {
  const to = Math.min(CLOSE, Math.max(OPEN, t))
  const frames = [...s.frames]
  let from = frames.findLast((f) => f.t <= to) ?? start
  while (to - from.t > 60) {
    from = advance(from, from.t + 60)
    if (!frames.some((f) => f.t === from.t)) frames.push(from)
  }
  frames.sort((a, b) => a.t - b.t)
  return { ...s, frames, world: to === from.t ? from : advance(from, to) }
}

let notes = 0

function reduce(s: State, a: Action): State {
  switch (a.do) {
    case 'goto': return travelTo(s, a.t)
    case 'step': return s.world.t >= CLOSE ? s : { ...s, world: advance(s.world, s.world.t + 1) }
    case 'change': {
      const world = copy(s.world)
      a.apply(world)
      return {
        world,
        frames: [...s.frames.filter((f) => f.t < world.t), world], // the old future no longer applies
        undo: [...s.undo.slice(-19), { world: s.world, frames: s.frames }],
        note: { id: ++notes, text: a.text, undoable: true },
      }
    }
    case 'undo': {
      const last = s.undo.at(-1)
      return last ? { ...last, undo: s.undo.slice(0, -1), note: { id: ++notes, text: 'Undone', undoable: false } } : s
    }
    case 'dismiss': return { ...s, note: null }
  }
}

export function useHotel(initial: number) {
  const [state, dispatch] = useReducer(reduce, { world: start, frames: [start], undo: [], note: null }, (s) => travelTo(s, initial))
  const [playing, setPlaying] = useState(false)
  const { world, note } = state

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => dispatch({ do: 'step' }), 200)
    return () => clearInterval(timer)
  }, [playing])
  const running = playing && world.t < CLOSE

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => dispatch({ do: 'dismiss' }), 8000)
    return () => clearTimeout(timer)
  }, [note])

  const readyAt = useMemo(() => forecast(world), [world])
  const alerts = useMemo(() => findAlerts(world, readyAt), [world, readyAt])

  return {
    world, readyAt, alerts, note, playing: running,
    goto: useCallback((t: number) => { setPlaying(false); dispatch({ do: 'goto', t }) }, []),
    play: useCallback(() => setPlaying((p) => !p), []),
    change: useCallback((text: string, apply: (w: World) => void) => dispatch({ do: 'change', text, apply }), []),
    undo: useCallback(() => dispatch({ do: 'undo' }), []),
    canUndo: state.undo.length > 0,
  }
}
export type Hotel = ReturnType<typeof useHotel>
