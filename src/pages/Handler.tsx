import { useEffect, useRef, useState } from 'react'
import { Bell, BellOff, Megaphone, Plus } from 'lucide-react'
import { useBoard, useLiveOrders, useNow, useWakeLock } from '../lib/hooks'
import { addOrder } from '../lib/orders'
import { chime, unlockAudio } from '../lib/announce'
import { Empty, Panel, StaffShell } from '../components/StaffShell'
import { OrderChip } from '../components/OrderChip'
import { OrderSheet } from '../components/OrderSheet'
import { Keypad } from '../components/Keypad'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { useMove } from '../components/useMove'
import type { Order } from '../lib/types'

const SOUND_KEY = 'rajdhani.handler.sound'

/**
 * Food handler terminal.
 *   Queue      → tap = token handed to kitchen  (→ Preparing)
 *   Preparing  → tap = food is ready            (→ Ready, announced on TV)
 *   Ready      → tap = handed to customer       (→ Served)
 */
export default function Handler({ admin = false }: { admin?: boolean }) {
  useWakeLock()
  const { orders, setOrders, conn, refetch } = useLiveOrders()
  const board = useBoard(orders)
  const now = useNow()
  const toast = useToast()
  const { move, recall, busy } = useMove(setOrders, refetch)
  const [sheet, setSheet] = useState<Order | null>(null)
  const [keypad, setKeypad] = useState(false)
  const [adding, setAdding] = useState(false)
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem(SOUND_KEY) === '1' } catch { return false }
  })

  // Soft chime when a new order lands in the queue.
  const seen = useRef<Set<number> | null>(null)
  useEffect(() => {
    const ids = new Set(board.queued.map((o) => o.id))
    if (seen.current && sound && [...ids].some((id) => !seen.current!.has(id))) chime('soft')
    seen.current = ids
  }, [board.queued, sound])

  const toggleSound = () => {
    const next = !sound
    if (next) { unlockAudio(); chime('soft') }
    setSound(next)
    try { localStorage.setItem(SOUND_KEY, next ? '1' : '0') } catch { /* ignore */ }
  }

  const add = async (n: number) => {
    setAdding(true)
    try {
      const o = await addOrder(n)
      setOrders((prev) => (prev.some((x) => x.id === o.id) ? prev : [...prev, o]))
      toast({ tone: 'ok', text: `#${n} added` })
      setKeypad(false)
    } catch (e) {
      toast({ tone: 'error', text: (e as Error).message })
    } finally {
      setAdding(false)
    }
  }

  const live = sheet ? orders.find((o) => o.id === sheet.id) ?? null : null

  return (
    <StaffShell
      title={admin ? 'Live board' : 'Food Handler'}
      conn={conn}
      actions={
        <>
          <button onClick={toggleSound} className={`rounded-lg p-2 ${sound ? 'text-brand-2' : 'text-muted'} hover:bg-surface-2`} title={sound ? 'New-order sound on' : 'New-order sound off'}>
            {sound ? <Bell size={18} /> : <BellOff size={18} />}
          </button>
          <button onClick={() => setKeypad(true)} className="btn-ghost px-3 py-1.5 text-sm"><Plus size={16} /> Add</button>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Ready" count={board.ready.length} tone="ready" hint="Tap when handed over">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {board.ready.map((o) => (
              <OrderChip
                key={o.id}
                order={o}
                now={now}
                sinceKey="ready_at"
                size="lg"
                disabled={busy.has(o.id)}
                onTap={() => move(o, 'served')}
                onMore={() => setSheet(o)}
                extra={
                  <button
                    onClick={() => recall(o)}
                    className="flex w-12 flex-col items-center justify-center gap-0.5 border-l border-ready/30 bg-ready/10 text-ready-ink hover:bg-ready/30 active:bg-ready/40"
                    title="Call again on TV"
                    aria-label={`Call ${o.order_no} again`}
                  >
                    <Megaphone size={18} />
                    {o.call_count > 1 && <span className="text-[10px] font-bold">×{o.call_count}</span>}
                  </button>
                }
              />
            ))}
          </div>
          {!board.ready.length && <Empty>No orders waiting for pickup</Empty>}
        </Panel>

        <Panel title="Preparing" count={board.preparing.length} tone="prep" hint="Tap when food is ready">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {board.preparing.map((o) => (
              <OrderChip key={o.id} order={o} now={now} sinceKey="preparing_at" size="lg" disabled={busy.has(o.id)} onTap={() => move(o, 'ready')} onMore={() => setSheet(o)} />
            ))}
          </div>
          {!board.preparing.length && <Empty>Kitchen is clear</Empty>}
        </Panel>

        <Panel title="Queue" count={board.queued.length} tone="queue" className="min-h-64 md:col-span-2" hint="Tap after giving the token to the kitchen">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
            {board.queued.map((o) => (
              <OrderChip key={o.id} order={o} now={now} sinceKey="created_at" disabled={busy.has(o.id)} onTap={() => move(o, 'preparing')} onMore={() => setSheet(o)} />
            ))}
          </div>
          {!board.queued.length && <Empty>Waiting for the cashier…</Empty>}
        </Panel>

        {admin && board.served.length > 0 && (
          <Panel title="Recently served" count={board.served.length} tone="brand" className="md:col-span-2" hint="Long-press to restore">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-12">
              {board.served.slice(0, 24).map((o) => (
                <OrderChip key={o.id} order={o} now={now} onTap={() => setSheet(o)} onMore={() => setSheet(o)} />
              ))}
            </div>
          </Panel>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-muted/70">Tip: long-press (or right-click) any number for more options — undo, call again, cancel.</p>

      <OrderSheet order={live} onClose={() => setSheet(null)} onMove={(o, to) => move(o, to)} onRecall={recall} canDelete={admin} />
      <Modal open={keypad} onClose={() => setKeypad(false)} title="Add order manually">
        <Keypad onSubmit={add} busy={adding} />
      </Modal>
    </StaffShell>
  )
}
