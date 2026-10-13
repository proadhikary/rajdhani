import { useRef, type ReactNode } from 'react'
import type { Order } from '../lib/types'
import { minutesSince } from '../lib/time'

const TONE = {
  queued: 'border-queue/40 bg-queue/10 text-queue-ink hover:bg-queue/20',
  preparing: 'border-prep/50 bg-prep/10 text-prep-ink hover:bg-prep/20',
  ready: 'border-ready/50 bg-ready/15 text-ready-ink hover:bg-ready/25',
  served: 'border-line bg-surface-2 text-muted',
  cancelled: 'border-line bg-surface-2 text-muted line-through',
} as const

/** Tappable order number. Tap = primary action, long-press / right-click = more options. */
export function OrderChip({ order, now, onTap, onMore, extra, sinceKey, size = 'md', disabled }: {
  order: Order
  now: number
  onTap?: () => void
  onMore?: () => void
  extra?: ReactNode
  sinceKey?: 'created_at' | 'preparing_at' | 'ready_at'
  size?: 'md' | 'lg'
  disabled?: boolean
}) {
  const timer = useRef<number | null>(null)
  const longPressed = useRef(false)

  const mins = sinceKey ? minutesSince(order[sinceKey] ?? order.created_at, now) : null
  const late = mins !== null && ((order.status === 'preparing' && mins >= 15) || (order.status === 'ready' && mins >= 10) || (order.status === 'queued' && mins >= 5))

  const start = () => {
    longPressed.current = false
    if (!onMore) return
    timer.current = window.setTimeout(() => {
      longPressed.current = true
      navigator.vibrate?.(30)
      onMore()
    }, 550)
  }
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }

  return (
    <div className={`anim-pop relative flex overflow-hidden rounded-2xl border transition ${TONE[order.status]} ${disabled ? 'opacity-50' : ''}`}>
      <button
        disabled={disabled}
        className={`flex flex-1 select-none flex-col items-center justify-center px-3 ${size === 'lg' ? 'min-h-24 py-3' : 'min-h-20 py-2'}`}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onContextMenu={(e) => {
          if (!onMore) return
          e.preventDefault()
          cancel()
          onMore()
        }}
        onClick={() => {
          if (longPressed.current) return
          onTap?.()
        }}
      >
        <span className={`num font-bold leading-none ${size === 'lg' ? 'text-5xl' : 'text-4xl'}`}>{order.order_no}</span>
        {mins !== null && (
          <span className={`mt-1 text-[11px] font-semibold uppercase tracking-wide ${late ? 'text-danger-ink' : 'opacity-60'}`}>
            {mins === 0 ? 'just now' : `${mins} min`}
          </span>
        )}
      </button>
      {extra}
    </div>
  )
}
