import { useState } from 'react'
import { useRooms, useSendRequest } from '../api'
import { btn } from '../components/ui'

const MAX = 500

export function Guest() {
  const rooms = useRooms()
  const send = useSendRequest()
  const [room, setRoom] = useState('')
  const [text, setText] = useState('')
  const occupied = rooms.data?.filter((r) => r.status === 'occupied') ?? []
  const result = send.data

  return (
    <div className="min-h-dvh bg-field">
      <header className="flex h-14 items-center px-4 md:px-6">
        <span className="text-sm font-medium tracking-[0.2em] text-forest uppercase">Butler</span>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-6 pb-16">
        <h1 className="text-[22px] leading-7 font-semibold">How can we help?</h1>
        <p className="mt-1">Ask for anything for your room in your own words. Housekeeping will see it right away.</p>

        {result ? (
          <section className="mt-6 bg-surface p-5" role="status">
            <h2 className="font-semibold">Thanks, we've got it.</h2>
            {result.status === 'processed' ? (
              <>
                <p className="mt-1 text-muted">Here's what we passed on to housekeeping:</p>
                <ul className="mt-3">
                  {result.tasks.map((t) => <li key={`t${t.id}`} className="border-b border-rule py-2">{t.description}</li>)}
                  {result.notes.map((n) => <li key={`n${n.id}`} className="border-b border-rule py-2 text-muted">{n.text}</li>)}
                </ul>
              </>
            ) : (
              <p className="mt-1 text-muted">A member of our team will read your request shortly.</p>
            )}
            <button className={`${btn.secondary} mt-5`} onClick={() => { send.reset(); setText('') }}>Send another request</button>
          </section>
        ) : (
          <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ room_number: room, text }) }}>
            <div>
              <label htmlFor="room" className="mb-1 block text-sm font-medium">Your room</label>
              <select id="room" required value={room} onChange={(e) => setRoom(e.target.value)}
                className="num min-h-11 w-full border border-control bg-surface px-3">
                <option value="" disabled>{rooms.isPending ? 'Loading rooms…' : 'Choose your room'}</option>
                {occupied.map((r) => <option key={r.number}>{r.number}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="text" className="mb-1 block text-sm font-medium">Your request</label>
              <textarea id="text" required rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
                aria-describedby="count" placeholder="Can I have extra towels, and please skip cleaning today."
                className="w-full border border-control bg-surface p-3 placeholder:text-muted" />
              <p id="count" className="num mt-1 text-right text-xs text-muted">{text.length} / {MAX}</p>
            </div>
            {send.isError && <p role="alert" className="text-sm text-dirty-ink">{send.error.message}</p>}
            <button className={btn.primary} disabled={send.isPending || !room || !text.trim()}>
              {send.isPending ? 'Sending…' : 'Send request'}
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
