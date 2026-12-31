import { useMemo, useState } from 'react'
import { Keyboard, Plus, Undo2 } from 'lucide-react'
import { useBoard, useLiveOrders, useNow, useSettings, useWakeLock } from '../lib/hooks'
import { addOrder, setStatus } from '../lib/orders'
import { Empty, Panel, StaffShell } from '../components/StaffShell'
import { OrderChip } from '../components/OrderChip'
import { Keypad } from '../components/Keypad'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import type { Order } from '../lib/types'

/** Skipped numbers this far below the highest entered one are still offered as quick buttons. */
const SKIP_WINDOW = 20

export default function Cashier() {
  useWakeLock()
  const { orders, setOrders, conn, refetch } = useLiveOrders()
  const board = useBoard(orders)
  const settings = useSettings()
  const now = useNow()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [keypad, setKeypad] = useState(false)

  // Latest order = most recently entered number today (numbers restart from 1 each day).
  const latest = useMemo(() => [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null, [orders])

  // Quick buttons are built from every number entered today (by any cashier), not just the
  // latest one: numbers that were skipped come first, then the next ones after the highest.
  // Undone (cancelled) numbers count as free again.
  const quick = useMemo(() => {
    const entered = new Set(orders.filter((o) => o.status !== 'cancelled').map((o) => o.order_no))
    const highest = Math.max(0, ...entered)
    const total = settings.quick_buttons
    const skipped: number[] = []
    for (let n = Math.max(1, highest - SKIP_WINDOW); n < highest && skipped.length < total - 2; n++) {
      if (!entered.has(n)) skipped.push(n)
    }
    const next = Array.from({ length: total - skipped.length }, (_, i) => highest + i + 1)
    return { highest, skipped, next }
  }, [orders, settings.quick_buttons])
  const cols = settings.quick_buttons % 4 === 0 ? 'grid-cols-4' : 'grid-cols-3'

  const add = async (n: number) => {
    if (busy) return
    setBusy(true)
    try {
      const o = await addOrder(n)
      setOrders((prev) => (prev.some((x) => x.id === o.id) ? prev : [...prev, o]))
      navigator.vibrate?.(20)
      toast({ tone: 'ok', text: `Order #${n} added to queue`, action: { label: 'Undo', run: () => undo(o) } }, 6000)
      setKeypad(false)
    } catch (e) {
      toast({ tone: 'error', text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const undo = async (o: Order) => {
    try {
      await setStatus(o, 'cancelled', 'queued')
      toast({ tone: 'info', text: `#${o.order_no} removed` })
      refetch()
    } catch (e) {
      toast({ tone: 'error', text: `Could not undo: ${(e as Error).message}` })
    }
  }

  return (
    <StaffShell title="Cashier" conn={conn}>
      <div className="mx-auto grid max-w-5xl gap-3 lg:grid-cols-[1fr_1.1fr]">
        {/* Entry column — the primary job */}
        <section className="card order-first p-4 lg:order-last">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted">Latest order</h2>
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-ready/40 bg-ready/15 px-5 py-4">
            <div>
              <div className="num text-6xl font-bold leading-none text-ready-ink">{latest ? latest.order_no : '—'}</div>
              <div className="mt-1 text-xs text-ready-ink/70">
                {latest ? `${latest.status === 'cancelled' ? 'Cancelled · ' : ''}entered ${new Date(latest.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'No orders yet today — numbers start from 1'}
              </div>
            </div>
            {latest && latest.status === 'queued' && (
              <button className="btn-ghost" onClick={() => undo(latest)} title="Remove this order">
                <Undo2 size={18} /> Undo
              </button>
            )}
          </div>

          <div className={`grid gap-2 ${cols}`}>
            {quick.skipped.map((n) => (
              <button
                key={n}
                disabled={busy}
                onClick={() => add(n)}
                title={`#${n} was skipped — tap to enter it`}
                className="flex h-20 flex-col items-center justify-center rounded-2xl border border-prep/50 bg-prep/15 transition hover:border-prep active:scale-95 disabled:opacity-30"
              >
                <span className="num text-4xl font-bold leading-none text-prep-ink">{n}</span>
                <span className="mt-1 text-xs font-semibold text-prep-ink/80">skipped</span>
              </button>
            ))}
            {quick.next.map((n) => (
              <button
                key={n}
                disabled={busy}
                onClick={() => add(n)}
                className="group flex h-20 flex-col items-center justify-center rounded-2xl border border-line bg-surface-2 transition hover:border-brand-2/60 active:scale-95 disabled:opacity-30"
              >
                <span className="num text-4xl font-bold leading-none">{n}</span>
                <span className="mt-1 text-xs font-semibold text-muted group-hover:text-brand-2">
                  <Plus size={11} className="-mt-0.5 inline" />{n - quick.highest}
                </span>
              </button>
            ))}
          </div>

          <button className="btn-ghost mt-3 h-14 w-full text-base" onClick={() => setKeypad(true)}>
            <Keyboard size={20} /> Enter manually
          </button>
        </section>

        {/* Live board for reference */}
        <div className="grid grid-cols-2 content-start gap-3">
          <Panel title="Ready" count={board.ready.length} tone="ready">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {board.ready.map((o) => <OrderChip key={o.id} order={o} now={now} sinceKey="ready_at" />)}
            </div>
            {!board.ready.length && <Empty>Nothing ready</Empty>}
          </Panel>
          <Panel title="Preparing" count={board.preparing.length} tone="prep">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {board.preparing.map((o) => <OrderChip key={o.id} order={o} now={now} sinceKey="preparing_at" />)}
            </div>
            {!board.preparing.length && <Empty>Kitchen is clear</Empty>}
          </Panel>
          <Panel title="In queue" count={board.queued.length} tone="queue" className="col-span-2" hint="Waiting for the food handler">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {board.queued.map((o) => <OrderChip key={o.id} order={o} now={now} sinceKey="created_at" />)}
            </div>
            {!board.queued.length && <Empty>Queue is empty</Empty>}
          </Panel>
        </div>
      </div>

      <Modal open={keypad} onClose={() => setKeypad(false)} title="Enter order number">
        <Keypad onSubmit={add} busy={busy} />
      </Modal>
    </StaffShell>
  )
}
