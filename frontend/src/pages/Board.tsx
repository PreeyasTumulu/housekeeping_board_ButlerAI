import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useResetDemo, useReviewInbox, useRooms, type RoomSummary, type Status } from '../api'
import { RoomSheet } from '../components/RoomSheet'
import { ReviewSheet } from '../components/ReviewSheet'
import { Icon, LABEL, Loading, Sheet, StatusPill } from '../components/ui'

const STATUSES: Status[] = ['occupied', 'dirty', 'ready']
const EMPTY: Record<Status, string> = {
  occupied: 'No occupied rooms.',
  dirty: 'No dirty rooms. Nice.',
  ready: 'No rooms ready yet.',
}

export function Board() {
  const rooms = useRooms()
  const review = useReviewInbox()
  const [tab, setTab] = useState<Status>('dirty')
  const [openRoom, setOpenRoom] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)

  const byStatus = (s: Status) => rooms.data?.filter((r) => r.status === s) ?? []
  const room = rooms.data?.find((r) => r.number === openRoom)
  const reviewCount = review.data?.length ?? 0

  return (
    <>
      <Header reviewCount={reviewCount} onReview={() => setReviewOpen(true)} />
      <main className="mx-auto max-w-300 px-4 pt-4 pb-24 md:px-6 md:pt-6">
        <h1 className="mb-3 text-[22px] leading-7 font-semibold">Rooms</h1>

        {rooms.isError && (
          <div role="alert" className="mb-3 flex items-center justify-between gap-3 bg-forest px-4 py-2 text-sm text-cream">
            <span>{rooms.data ? "Couldn't reach the server. Showing the last saved board." : "Couldn't load the rooms."}</span>
            <button onClick={() => rooms.refetch()} className="min-h-11 flex-none border border-cream px-4 transition-colors hover:bg-cream hover:text-forest">Retry</button>
          </div>
        )}

        {/* A segmented control (pressed buttons), not ARIA tabs: on desktop all three groups show at once. */}
        <div role="group" aria-label="Show rooms by status"
          className="sticky top-14 z-10 grid grid-cols-3 border border-forest bg-ground md:hidden">
          {STATUSES.map((s) => (
            <button key={s} aria-pressed={tab === s} onClick={() => setTab(s)}
              className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium transition-colors not-first:border-l not-first:border-forest hover:bg-raised aria-pressed:bg-forest aria-pressed:text-cream">
              {LABEL[s]} <span className="num">{rooms.data ? byStatus(s).length : '–'}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 md:grid md:grid-cols-3 md:gap-6">
          {STATUSES.map((s) => (
            <section key={s} aria-label={LABEL[s]} className={tab === s ? '' : 'hidden md:block'}>
              <h2 className="mb-2 hidden items-baseline gap-2 font-semibold md:flex">
                {LABEL[s]} <span className="num text-sm text-muted">{byStatus(s).length}</span>
              </h2>
              {rooms.isPending ? <Skeleton /> : byStatus(s).length ? (
                <ul className="grid gap-2 md:gap-3">
                  {byStatus(s).map((r) => <li key={r.number}><RoomCard room={r} onOpen={() => setOpenRoom(r.number)} /></li>)}
                </ul>
              ) : !rooms.isError && <p className="py-6 text-center text-sm text-muted">{EMPTY[s]}</p>}
            </section>
          ))}
        </div>
      </main>

      <Sheet open={!!room} onClose={() => setOpenRoom(null)} label={`Room ${openRoom}`}>
        {room && <RoomSheet room={room} onClose={() => setOpenRoom(null)} />}
      </Sheet>
      <Sheet open={reviewOpen} onClose={() => setReviewOpen(false)} label="Needs review">
        <ReviewSheet onClose={() => setReviewOpen(false)} />
      </Sheet>

      <Toast />
    </>
  )
}

function RoomCard({ room, onOpen }: { room: RoomSummary; onOpen: () => void }) {
  const assignee = room.cleaning_task?.assignee?.name
  const guestTasks = room.open_task_count - (room.cleaning_task ? 1 : 0)
  const meta = [
    room.status === 'dirty' && (assignee ?? 'Unassigned'),
    guestTasks > 0 && `${guestTasks} request${guestTasks > 1 ? 's' : ''}`,
    room.note_count > 0 && `${room.note_count} note${room.note_count > 1 ? 's' : ''}`,
  ].filter(Boolean)
  return (
    <button onClick={onOpen}
      className="grid min-h-18 w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 border border-border bg-surface px-4 py-3.5 text-left transition-colors hover:bg-raised active:bg-raised">
      <span className="num text-[28px] leading-8">{room.number}</span>
      <StatusPill status={room.status} />
      {(meta.length > 0 || room.arriving_today) && (
        <span className="col-span-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          {meta.join(' · ')}
          {room.arriving_today && <span className="border border-control px-1.5 text-xs leading-5 text-ink">Arriving today</span>}
        </span>
      )}
    </button>
  )
}

const Skeleton = () => (
  <div className="grid gap-2">
    {[0, 1, 2].map((i) => <Loading key={i} className="h-18 border border-border" />)}
  </div>
)

function Header({ reviewCount, onReview }: { reviewCount: number; onReview: () => void }) {
  const reset = useResetDemo()
  const menu = useRef<HTMLDetailsElement>(null)
  // <details> doesn't close on an outside tap or Esc by itself.
  useEffect(() => {
    const close = (e: Event) => {
      const d = menu.current
      if (!d?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node)) {
        d.open = false
        if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-ground px-4 md:px-6">
      <span className="text-sm font-medium tracking-[0.2em] whitespace-nowrap text-forest uppercase">
        Butler<span className="hidden md:inline"> · Housekeeping</span>
      </span>
      <div className="flex items-center gap-1">
        {reviewCount > 0 && (
          <button onClick={onReview}
            className="flex min-h-11 items-center gap-2 border border-forest px-3 text-sm font-medium whitespace-nowrap text-forest transition-colors hover:bg-forest hover:text-cream">
            Needs review
            <span className="num min-w-5 rounded-full bg-review px-1.5 text-center text-xs leading-5 text-cream">{reviewCount}</span>
          </button>
        )}
        <details ref={menu} className="relative">
          <summary aria-label="More actions" className="grid size-11 cursor-pointer list-none place-items-center transition-colors hover:bg-raised [&::-webkit-details-marker]:hidden">
            <Icon name="more" className="size-5" />
          </summary>
          <div className="absolute right-0 z-30 mt-1 grid w-48 border border-border bg-surface py-1 text-sm shadow-[0_8px_24px_rgb(35_35_35/.12)]">
            <a href="/manager" className="px-4 py-3 hover:bg-raised">Manager view, 500 rooms</a>
            <a href="/guest" className="px-4 py-3 hover:bg-raised">Guest request page</a>
            <button className="px-4 py-3 text-left hover:bg-raised" disabled={reset.isPending}
              onClick={() => {
                menu.current!.open = false
                if (confirm('Reset the demo? This restores the sample rooms and clears all guest requests.')) reset.mutate()
              }}>
              {reset.isPending ? 'Resetting…' : 'Reset demo'}
            </button>
          </div>
        </details>
      </div>
    </header>
  )
}

/**
 * Shows the latest failed-action message for 4s (fired by the mutation cache in api.ts).
 * While a sheet is open the rest of the page is inert (modal <dialog>), so the toast goes inside the sheet.
 */
function Toast() {
  const [toast, setToast] = useState<{ msg: string; host: Element } | null>(null)
  useEffect(() => {
    let timer: number
    const show = (e: Event) => {
      setToast({ msg: (e as CustomEvent<string>).detail, host: document.querySelector('dialog[open]') ?? document.body })
      clearTimeout(timer)
      timer = window.setTimeout(() => setToast(null), 4000)
    }
    window.addEventListener('toast', show)
    return () => { window.removeEventListener('toast', show); clearTimeout(timer) }
  }, [])
  // If its sheet closes first, keep the message on screen: move it back to the page.
  const host = toast?.host
  useEffect(() => {
    if (!(host instanceof HTMLDialogElement)) return
    const back = () => setToast((t) => t && { ...t, host: document.body })
    host.addEventListener('close', back)
    return () => host.removeEventListener('close', back)
  }, [host])
  return toast && createPortal(
    <div role="alert" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md bg-forest px-4 py-3 text-sm text-cream">
      {toast.msg}
    </div>,
    toast.host,
  )
}
