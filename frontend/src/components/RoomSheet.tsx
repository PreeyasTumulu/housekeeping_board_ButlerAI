import { useState } from 'react'
import {
  useAssign, useCompleteCleaning, useRoom, useRoomAction, useSendRequest, useStaff, type RoomSummary,
} from '../api'
import { btn, Heading, Loading, SheetBody, SheetHeader, StatusPill } from './ui'

export function RoomSheet({ room, onClose }: { room: RoomSummary; onClose: () => void }) {
  const detail = useRoom(room.number)
  const staff = useStaff()
  const roomAction = useRoomAction()
  const complete = useCompleteCleaning()
  const assign = useAssign()
  // Right after a checkout the board (optimistic) doesn't know the new task yet; the detail does.
  const task = room.cleaning_task ?? detail.data?.tasks.find((t) => t.kind === 'cleaning') ?? null
  const busy = roomAction.isPending || complete.isPending

  // Close straight away: the board already shows the new status (optimistic), and rolls back on error.
  const act = () => {
    if (room.status === 'occupied') roomAction.mutate({ number: room.number, action: 'checkout' })
    else if (room.status === 'ready') roomAction.mutate({ number: room.number, action: 'checkin' })
    else if (task) complete.mutate({ taskId: task.id, number: room.number })
    onClose()
  }
  const label = { occupied: 'Check out', dirty: 'Mark cleaned', ready: 'Check in' }[room.status]
  const otherTasks = detail.data?.tasks.filter((t) => t.kind !== 'cleaning') ?? []

  return (
    <>
      <SheetHeader onClose={onClose}>
        <h2 className="num text-[40px] leading-11">{room.number}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <StatusPill status={room.status} />
          {room.arriving_today && <span className="border border-control px-1.5 text-xs leading-5">Arriving today</span>}
        </div>
      </SheetHeader>

      <SheetBody>
        {room.status === 'dirty' && (
          <section>
            <Heading>Cleaner</Heading>
            {task ? (
              <div className="flex flex-wrap gap-2">
                {staff.data?.map((s) => (
                  <button key={s.id} className={btn.chip} aria-pressed={task.assignee?.id === s.id}
                    onClick={() => assign.mutate({ taskId: task.id, number: room.number,
                      staff: task.assignee?.id === s.id ? null : s })}>
                    {s.name}
                  </button>
                ))}
                {task.assignee && (
                  <button className={btn.text}
                    onClick={() => assign.mutate({ taskId: task.id, number: room.number, staff: null })}>
                    Clear
                  </button>
                )}
              </div>
            ) : detail.isFetching ? <Loading /> : (
              <p className="text-sm text-muted">No cleaning task on this room.</p>
            )}
          </section>
        )}

        <Heading>Guest requests</Heading>
        {detail.isPending ? <Loading /> : otherTasks.length ? (
          <ul>{otherTasks.map((t) => <li key={t.id} className="border-b border-rule py-2.5 break-words">{t.description}</li>)}</ul>
        ) : <p className="text-muted">None</p>}

        <Heading>Guest notes</Heading>
        {detail.isPending ? <Loading /> : detail.data?.notes.length ? (
          <ul>{detail.data.notes.map((n) => <li key={n.id} className="border-b border-rule py-2.5 break-words text-muted">“{n.text}”</li>)}</ul>
        ) : <p className="text-muted">None</p>}

        {room.status === 'occupied' && <AddRequest number={room.number} />}
      </SheetBody>

      <footer className="border-t border-rule px-4 pt-3 pb-5">
        <button className={btn.primary} onClick={act} disabled={busy || (room.status === 'dirty' && !task)}>
          {label}
        </button>
      </footer>
    </>
  )
}

/** Staff can type a request on the guest's behalf (e.g. from a phone call). Same AI path as the guest page. */
function AddRequest({ number }: { number: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const send = useSendRequest()
  if (!open) return <button className={`${btn.text} mt-3 -ml-2`} onClick={() => setOpen(true)}>Add guest request</button>
  return (
    <form className="mt-5" onSubmit={(e) => {
      e.preventDefault()
      send.mutate({ room_number: number, text }, { onSuccess: () => { setText(''); setOpen(false) } })
    }}>
      <label htmlFor="req" className="mb-1 block text-sm font-medium text-muted">What did the guest ask for?</label>
      <textarea id="req" name="request" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={3} required
        className="w-full border border-control bg-ground p-3" />
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" className={btn.text} onClick={() => setOpen(false)}>Cancel</button>
        <button className={btn.secondary} disabled={send.isPending}>
          {send.isPending ? 'Sending…' : 'Add request'}
        </button>
      </div>
    </form>
  )
}
