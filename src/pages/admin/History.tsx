import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { STATUS_LABEL } from '../../lib/orders'
import { businessDate, fmtDuration, fmtTime } from '../../lib/time'
import { useSettings } from '../../lib/hooks'
import type { Order, OrderStatus } from '../../lib/types'
import { OrderSheet } from '../../components/OrderSheet'
import { useMove } from '../../components/useMove'
import { computeStats, fmtSecs } from './stats'

const BADGE: Record<OrderStatus, string> = {
  queued: 'bg-queue/15 text-queue-ink',
  preparing: 'bg-prep/15 text-prep-ink',
  ready: 'bg-ready/15 text-ready-ink',
  served: 'bg-surface-2 text-muted',
  cancelled: 'bg-danger/10 text-danger-ink',
}

export default function HistoryTab() {
  const today = businessDate(useSettings().day_reset_hour)
  const [date, setDate] = useState(today)
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [sheet, setSheet] = useState<Order | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('orders').select('*').eq('business_date', date).order('created_at', { ascending: false })
    setOrders((data ?? []) as Order[])
    setLoading(false)
  }, [date])
  useEffect(() => { load() }, [load])

  const { move, recall } = useMove(setOrders, load)
  const stats = useMemo(() => computeStats(orders), [orders])
  const rows = useMemo(
    () => orders.filter((o) => (filter === 'all' || o.status === filter) && (!query || String(o.order_no).includes(query))),
    [orders, filter, query],
  )

  const exportCsv = () => {
    const head = ['order_no', 'status', 'entered', 'sent_to_kitchen', 'ready', 'served', 'cancelled', 'queue_secs', 'prep_secs', 'wait_secs', 'times_called']
    const s = (a: string | null, b: string | null) => (a && b ? Math.round((+new Date(b) - +new Date(a)) / 1000) : '')
    const lines = orders.map((o) => [o.order_no, o.status, o.created_at, o.preparing_at ?? '', o.ready_at ?? '', o.served_at ?? '', o.cancelled_at ?? '', s(o.created_at, o.preparing_at), s(o.preparing_at, o.ready_at), s(o.created_at, o.ready_at), o.call_count].join(','))
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `rajdhani-orders-${date}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <input type="date" className="field w-auto py-2" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        <select className="field w-auto py-2" value={filter} onChange={(e) => setFilter(e.target.value as OrderStatus | 'all')}>
          <option value="all">All statuses</option>
          {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <input className="field w-32 py-2" inputMode="numeric" placeholder="Order #" value={query} onChange={(e) => setQuery(e.target.value.replace(/\D/g, ''))} />
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost py-2" onClick={load} title="Refresh"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
          <button className="btn-ghost py-2" onClick={exportCsv} disabled={!orders.length}><Download size={16} /> CSV</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm text-muted">
        <span><b className="text-ink">{stats.total}</b> orders</span>
        <span><b className="text-ink">{stats.cancelled}</b> cancelled</span>
        <span>avg prep <b className="text-ink">{fmtSecs(stats.avgPrep)}</b></span>
        <span>avg wait <b className="text-ink">{fmtSecs(stats.avgWait)}</b></span>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Entered</th>
              <th className="px-4 py-3">Kitchen</th>
              <th className="px-4 py-3">Ready</th>
              <th className="px-4 py-3">Collected</th>
              <th className="px-4 py-3 text-right">Prep</th>
              <th className="px-4 py-3 text-right">Wait</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id} className="cursor-pointer border-b border-line/50 hover:bg-surface-2" onClick={() => setSheet(o)}>
                <td className="num px-4 py-2 text-2xl font-bold">{o.order_no}</td>
                <td className="px-4 py-2"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${BADGE[o.status]}`}>{STATUS_LABEL[o.status]}</span></td>
                <td className="px-4 py-2">{fmtTime(o.created_at)}</td>
                <td className="px-4 py-2">{fmtTime(o.preparing_at)}</td>
                <td className="px-4 py-2">{fmtTime(o.ready_at)}</td>
                <td className="px-4 py-2">{fmtTime(o.served_at)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtDuration(o.preparing_at, o.ready_at)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtDuration(o.created_at, o.ready_at)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted">{loading ? 'Loading…' : 'No orders for this day'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <OrderSheet order={sheet ? orders.find((o) => o.id === sheet.id) ?? null : null} onClose={() => { setSheet(null); load() }} onMove={(o, to) => move(o, to, { undo: false })} onRecall={recall} canDelete />
    </div>
  )
}
