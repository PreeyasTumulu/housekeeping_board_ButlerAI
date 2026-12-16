import { useState } from 'react'
import { useDismiss, useResolve, useReviewInbox, type GuestRequest, type Item } from '../api'
import { btn, Loading, SheetBody, SheetHeader } from './ui'

const timeOnly = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })
const dateAndTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
/** "09:15" for today, "15 Dec 2026, 09:15" for older requests still waiting. */
const time = (iso: string) => {
  const d = new Date(iso)
  return (d.toDateString() === new Date().toDateString() ? timeOnly : dateAndTime).format(d)
}

export function ReviewSheet({ onClose }: { onClose: () => void }) {
  const inbox = useReviewInbox()
  return (
    <>
      <SheetHeader onClose={onClose}>
        <h2 className="text-[22px] leading-7 font-semibold">Needs review</h2>
        <p className="text-sm text-muted">Guest requests the AI couldn't turn into tasks safely.</p>
      </SheetHeader>
      <SheetBody>
        {inbox.isPending && <Loading className="h-32" />}
        {inbox.isError && !inbox.data && (
          <p role="alert" className="text-sm text-dirty-ink">{inbox.error.message}</p>
        )}
        {inbox.data?.length === 0 && <p className="py-6 text-center text-sm text-muted">Nothing to review. All caught up.</p>}
        <ul className="grid gap-3">
          {inbox.data?.map((r) => <Request key={r.id} request={r} />)}
        </ul>
      </SheetBody>
    </>
  )
}

function Request({ request }: { request: GuestRequest }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const resolve = useResolve()
  const dismiss = useDismiss()
  const set = (i: number, change: Partial<Item>) =>
    setItems((xs) => xs!.map((x, j) => (j === i ? { ...x, ...change } : x)))
  const filled = items?.filter((x) => x.text.trim()) ?? []

  return (
    <li className="border border-border bg-ground p-4">
      <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
        <span>Room <span className="num text-base text-ink">{request.room_number}</span></span>
        <span>{time(request.created_at)}</span>
      </div>
      <p className="mt-2 break-words">“{request.text}”</p>
      {request.review_reason && <p className="mt-1 text-sm text-dirty-ink">{request.review_reason}</p>}

      {items ? (
        <form className="mt-4 grid gap-2" onSubmit={(e) => {
          e.preventDefault()
          if (filled.length) resolve.mutate({ id: request.id, items: filled })
          else (e.currentTarget.querySelector('input') as HTMLInputElement).focus()
        }}>
          {items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <select aria-label="Task or note" value={item.kind} onChange={(e) => set(i, { kind: e.target.value as Item['kind'] })}
                className="min-h-11 border border-control bg-surface px-2 text-sm">
                <option value="task">Task</option>
                <option value="note">Note</option>
              </select>
              <input aria-label={item.kind === 'task' ? 'Task to do' : 'Note'} value={item.text} maxLength={120}
                name={`item-${i}`} autoComplete="off"
                placeholder={item.kind === 'task' ? 'e.g. Bring extra towels…' : 'e.g. Guest is allergic to feathers…'}
                onChange={(e) => set(i, { text: e.target.value })}
                className="min-h-11 min-w-0 flex-1 border border-control bg-surface px-3 placeholder:text-muted" />
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {items.length < 5
              ? <button type="button" className={`${btn.text} -ml-2`} onClick={() => setItems([...items, { kind: 'task', text: '' }])}>Add another</button>
              : <span />}
            <div className="flex gap-2">
              <button type="button" className={btn.text} onClick={() => setItems(null)}>Cancel</button>
              <button className={btn.secondary} disabled={resolve.isPending}>{resolve.isPending ? 'Saving…' : 'Save to room'}</button>
            </div>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex gap-2">
          <button className={btn.secondary} onClick={() => setItems([{ kind: 'task', text: '' }])}>Add tasks or notes</button>
          <button className={btn.text} onClick={() => confirm("Dismiss this request? Nothing will be added to the room, and it can't be undone.") && dismiss.mutate(request.id)} disabled={dismiss.isPending}>Dismiss</button>
        </div>
      )}
    </li>
  )
}
