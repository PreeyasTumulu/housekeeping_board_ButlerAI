import { useEffect, useState } from 'react'
import { useResetDemo, useReviewInbox, useRooms, type RoomSummary, type Status } from '../api'
import { RoomSheet } from '../components/RoomSheet'
import { ReviewSheet } from '../components/ReviewSheet'
import { Icon, LABEL, Sheet, StatusPill } from '../components/ui'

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
  const toast = useToast()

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
            <button onClick={() => rooms.refetch()} className="min-h-9 border border-cream px-3">Retry</button>
          </div>
        )}

        <div role="tablist" aria-label="Room status"
          className="sticky top-14 z-10 grid grid-cols-3 border border-forest bg-ground md:hidden">
          {STATUSES.map((s) => (
            <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
              className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium transition-colors not-first:border-l not-first:border-forest aria-selected:bg-forest aria-selected:text-cream">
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

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md bg-forest px-4 py-3 text-sm text-cream">
          {toast}
        </div>
      )}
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
  <div className="grid gap-2" aria-label="Loading rooms">
    {[0, 1, 2].map((i) => <div key={i} className="h-18 animate-pulse border border-border bg-raised" />)}
  </div>
)

function Header({ reviewCount, onReview }: { reviewCount: number; onReview: () => void }) {
  const reset = useResetDemo()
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
        <details className="relative">
          <summary aria-label="More" className="grid size-11 cursor-pointer list-none place-items-center [&::-webkit-details-marker]:hidden">
            <Icon name="more" className="size-5" />
          </summary>
          <div className="absolute right-0 z-30 mt-1 grid w-48 border border-border bg-surface py-1 text-sm shadow-[0_8px_24px_rgb(35_35_35/.12)]">
            <a href="/guest" className="px-4 py-3 hover:bg-raised">Guest request page</a>
            <button className="px-4 py-3 text-left hover:bg-raised" disabled={reset.isPending}
              onClick={(e) => { reset.mutate(); (e.currentTarget.closest('details') as HTMLDetailsElement).open = false }}>
              {reset.isPending ? 'Resetting…' : 'Reset demo'}
            </button>
          </div>
        </details>
      </div>
    </header>
  )
}

/** Shows the latest failed-action message for 4s (fired by the mutation cache in api.ts). */
function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let timer: number
    const show = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail)
      clearTimeout(timer)
      timer = window.setTimeout(() => setMsg(null), 4000)
    }
    window.addEventListener('toast', show)
    return () => { window.removeEventListener('toast', show); clearTimeout(timer) }
  }, [])
  return msg
}
