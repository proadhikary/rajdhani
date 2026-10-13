import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { BellRing, CheckCircle2, ChefHat, Clock, PackageCheck, Search, X } from 'lucide-react'
import { useBoard, useLiveOrders, useNow, useSettings } from '../lib/hooks'
import { chime, unlockAudio } from '../lib/announce'
import { minutesSince } from '../lib/time'
import { ConnBadge } from '../components/ConnBadge'
import { Logo } from '../components/Logo'
import type { Order } from '../lib/types'

const KEY = 'rajdhani.track.order'
const STEPS = [
  { key: 'queued', label: 'Received', icon: Clock },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready', label: 'Ready', icon: CheckCircle2 },
] as const

/** Public page customers open by scanning the QR on the TV. */
export default function Track() {
  const [params, setParams] = useSearchParams()
  const { orders, loaded, conn } = useLiveOrders()
  const board = useBoard(orders)
  const settings = useSettings()
  const now = useNow()
  const [input, setInput] = useState('')
  const [alerts, setAlerts] = useState(false)

  const mine = Number(params.get('o') ?? (() => { try { return localStorage.getItem(KEY) } catch { return null } })() ?? 0) || null

  // Most recent order with this number (numbers repeat across days).
  const order: Order | null = useMemo(() => {
    if (!mine) return null
    return orders.filter((o) => o.order_no === mine).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
  }, [orders, mine])

  const ready = useMemo(() => {
    const limit = settings.ready_display_minutes
    return limit > 0 ? board.ready.filter((o) => minutesSince(o.ready_at, now) < limit) : board.ready
  }, [board.ready, settings.ready_display_minutes, now])

  // Alert once when my order turns ready.
  const prevStatus = useRef<string | null>(null)
  useEffect(() => {
    const s = order?.status ?? null
    if (prevStatus.current && prevStatus.current !== 'ready' && s === 'ready') {
      navigator.vibrate?.([300, 120, 300, 120, 600])
      if (alerts) chime('ready')
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`Order #${order!.order_no} is ready!`, { body: 'Please collect it from the counter.', icon: '/logo.png', tag: 'rajdhani-ready' })
        } catch { /* some mobile browsers only allow notifications from a service worker */ }
      }
    }
    prevStatus.current = s
  }, [order, alerts])

  const track = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(input)
    if (!n) return
    try { localStorage.setItem(KEY, String(n)) } catch { /* ignore */ }
    setParams({ o: String(n) })
    setInput('')
    enableAlerts()
  }
  const clear = () => {
    try { localStorage.removeItem(KEY) } catch { /* ignore */ }
    setParams({})
  }
  const enableAlerts = () => {
    unlockAudio()
    setAlerts(true)
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {})
  }

  const stepIndex = order ? STEPS.findIndex((s) => s.key === order.status) : -1

  return (
    <div className="app-bg min-h-full pb-10">
      <header className="flex flex-col items-center px-4 pt-6">
        <Logo className="w-64 max-w-[80%]" />
        <div className="mt-3"><ConnBadge conn={conn} /></div>
      </header>

      <main className="mx-auto mt-6 max-w-md space-y-4 px-4">
        {/* My order */}
        {mine ? (
          <section className={`card relative overflow-hidden p-5 ${order?.status === 'ready' ? 'border-ready bg-ready/10' : ''}`}>
            <button onClick={clear} className="absolute right-3 top-3 rounded-full p-1.5 text-muted hover:bg-surface-2" aria-label="Track a different order"><X size={18} /></button>
            <div className="text-xs font-semibold uppercase tracking-widest text-muted">Your order</div>
            <div className="num text-7xl font-extrabold leading-none">#{mine}</div>

            {!loaded ? (
              <p className="mt-4 text-sm text-muted">Loading…</p>
            ) : !order ? (
              <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-muted">We haven’t received this number yet. It will appear here as soon as the cashier enters it — keep this page open.</p>
            ) : order.status === 'served' ? (
              <p className="mt-4 flex items-center gap-2 text-lg font-semibold text-muted"><PackageCheck /> Collected. Enjoy your meal!</p>
            ) : order.status === 'cancelled' ? (
              <p className="mt-4 text-lg font-semibold text-red-300">This order was cancelled. Please check at the counter.</p>
            ) : (
              <>
                {order.status === 'ready' && (
                  <div className="anim-pop mt-4 rounded-2xl bg-ready px-4 py-3 text-center text-xl font-extrabold uppercase text-black">Ready — please collect!</div>
                )}
                <ol className="mt-5 flex items-center">
                  {STEPS.map((s, i) => {
                    const done = i <= stepIndex
                    const Icon = s.icon
                    return (
                      <li key={s.key} className="flex flex-1 items-center last:flex-none">
                        <div className="flex flex-col items-center gap-1">
                          <div className={`flex h-11 w-11 items-center justify-center rounded-full border-2 ${done ? (i === 2 ? 'border-ready bg-ready text-black' : 'border-brand-2 bg-brand-2 text-black') : 'border-line text-muted'} ${i === stepIndex && i < 2 ? 'animate-pulse' : ''}`}>
                            <Icon size={20} />
                          </div>
                          <span className={`text-xs font-semibold ${done ? 'text-ink' : 'text-muted'}`}>{s.label}</span>
                        </div>
                        {i < STEPS.length - 1 && <div className={`mx-1 mb-5 h-0.5 flex-1 ${i < stepIndex ? 'bg-brand-2' : 'bg-line'}`} />}
                      </li>
                    )
                  })}
                </ol>
                {order.status === 'queued' && board.queued.findIndex((o) => o.id === order.id) > 0 && (
                  <p className="mt-4 text-center text-sm text-muted">{board.queued.findIndex((o) => o.id === order.id)} order(s) ahead of you in the queue</p>
                )}
              </>
            )}

            {order && ['queued', 'preparing'].includes(order.status) && !alerts && (
              <button onClick={enableAlerts} className="btn-primary mt-5 w-full"><BellRing size={18} /> Alert me when it’s ready</button>
            )}
            {alerts && order && ['queued', 'preparing'].includes(order.status) && (
              <p className="mt-4 text-center text-xs text-muted">🔔 We’ll buzz & ring when it’s ready. Keep this page open.</p>
            )}
          </section>
        ) : (
          <form onSubmit={track} className="card p-5">
            <label htmlFor="ord" className="text-lg font-bold">Track your order</label>
            <p className="mb-3 text-sm text-muted">Enter the order number printed on your bill.</p>
            <div className="flex gap-2">
              <input id="ord" className="field num text-2xl" inputMode="numeric" placeholder="e.g. 103" value={input} onChange={(e) => setInput(e.target.value.replace(/\D/g, '').slice(0, 5))} autoFocus />
              <button className="btn-primary px-5" disabled={!input}><Search size={20} /></button>
            </div>
          </form>
        )}

        {/* Public board */}
        <div className="grid grid-cols-2 gap-3">
          <MiniBoard title="Ready" tone="ready" orders={ready} mine={mine} />
          <MiniBoard title="Preparing" tone="prep" orders={board.preparing} mine={mine} />
        </div>
        <p className="text-center text-xs text-muted/70">{settings.ticker}</p>
      </main>
    </div>
  )
}

function MiniBoard({ title, tone, orders, mine }: { title: string; tone: 'ready' | 'prep'; orders: Order[]; mine: number | null }) {
  return (
    <section className={`card p-3 ${tone === 'ready' ? 'border-ready/40' : 'border-prep/40'}`}>
      <h2 className={`mb-2 text-xs font-bold uppercase tracking-widest ${tone === 'ready' ? 'text-ready' : 'text-prep'}`}>{title} · {orders.length}</h2>
      <div className="flex flex-wrap gap-1.5">
        {orders.map((o) => (
          <span key={o.id} className={`num rounded-lg px-2.5 py-0.5 text-2xl font-bold ${o.order_no === mine ? 'bg-brand-2 text-black ring-2 ring-brand-2' : tone === 'ready' ? 'bg-ready/20' : 'bg-prep/15 text-amber-100'}`}>
            {o.order_no}
          </span>
        ))}
        {!orders.length && <span className="text-sm text-muted/60">—</span>}
      </div>
    </section>
  )
}
