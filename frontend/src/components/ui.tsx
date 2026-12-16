import { useEffect, useRef, type ReactNode } from 'react'
import type { Status } from '../api'

export const LABEL: Record<Status, string> = { occupied: 'Occupied', dirty: 'Dirty', ready: 'Ready' }

const PATHS = {
  occupied: 'M2 12V5M2 9h12v3M5 9V7h7a2 2 0 0 1 2 2',
  dirty: 'M4 14l6-6M9 3l4 4M11 1l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
  ready: 'M3 8.5l3 3 7-7',
  close: 'M4 4l8 8M12 4l-8 8',
  more: 'M8 3.5h.01M8 8h.01M8 12.5h.01',
}

export function Icon({ name, className = 'size-4' }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.5 : 1.5}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

const PILL: Record<Status, string> = {
  occupied: 'bg-occupied-bg text-occupied-ink [--dot:var(--color-occupied)]',
  dirty: 'bg-dirty-bg text-dirty-ink [--dot:var(--color-dirty)]',
  ready: 'bg-ready-bg text-ready-ink [--dot:var(--color-ready)]',
}

/** Status is shown three ways at once: dot, icon and word. */
export function StatusPill({ status }: { status: Status }) {
  return (
    <span className={`inline-flex h-6 flex-none items-center gap-1.5 whitespace-nowrap rounded-full pl-2 pr-2.5 text-xs font-medium ${PILL[status]}`}>
      <span className="size-2 rounded-full bg-(--dot)" />
      <Icon name={status} className="size-3.5" />
      {LABEL[status]}
    </span>
  )
}

export const btn = {
  primary: 'h-13 w-full bg-forest text-cream font-medium transition-opacity hover:opacity-90 active:opacity-80 disabled:opacity-50',
  secondary:
    'min-h-11 border border-forest px-4 text-sm font-medium text-forest transition-colors hover:bg-forest hover:text-cream disabled:opacity-50',
  chip: 'min-h-11 border border-control px-3.5 text-sm transition-colors hover:border-forest aria-pressed:border-forest aria-pressed:bg-forest aria-pressed:text-cream',
  text: 'min-h-11 px-2 text-sm font-medium text-forest underline-offset-4 hover:underline',
}

/** Bottom sheet on a phone, right-hand panel from 900px. Native <dialog>: focus trap and Esc for free. */
export function Sheet({ open, onClose, label, children }: {
  open: boolean; onClose: () => void; label: string; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && !d?.open) d?.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-x-0 top-auto bottom-0 m-0 flex h-[85dvh] max-h-none w-full max-w-none flex-col bg-surface text-ink
        shadow-[0_-8px_24px_rgb(35_35_35/.12)] backdrop:bg-ink/35
        transition-transform duration-400 ease-cervo starting:translate-y-full not-open:hidden
        md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:w-105 md:shadow-[-8px_0_24px_rgb(35_35_35/.12)] md:starting:translate-x-full md:starting:translate-y-0">
      {open && children}
    </dialog>
  )
}

export function SheetHeader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <header className="flex items-start justify-between gap-4 border-b border-rule p-4">
      <div>{children}</div>
      <button onClick={onClose} aria-label="Close" className="-m-2 grid size-11 flex-none place-items-center transition-colors hover:bg-raised">
        <Icon name="close" className="size-5" />
      </button>
    </header>
  )
}

/** Scrolling body of a sheet; contain stops the page behind it from scrolling. */
export const SheetBody = ({ children }: { children: ReactNode }) => (
  <div className="flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
)

/** Placeholder block while data loads; announced once as "Loading…". */
export const Loading = ({ className = 'h-10' }: { className?: string }) => (
  <div role="status" className={`animate-pulse bg-raised ${className}`}><span className="sr-only">Loading…</span></div>
)

export const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-5 mb-1 text-sm font-medium text-muted first:mt-0">{children}</h3>
)
