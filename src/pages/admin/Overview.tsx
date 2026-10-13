import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ExternalLink, Moon, Printer } from 'lucide-react'
import { useLiveOrders } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import { todayIST } from '../../lib/time'
import { useToast } from '../../components/Toast'
import { Modal } from '../../components/Modal'
import { computeStats, fmtSecs } from './stats'

export default function Overview() {
  const { orders, refetch } = useLiveOrders()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const today = todayIST()
  const todays = useMemo(() => orders.filter((o) => o.business_date === today), [orders, today])
  const s = useMemo(() => computeStats(todays), [todays])
  const trackUrl = `${window.location.origin}/track`

  const closeDay = async () => {
    const { data, error } = await supabase.rpc('close_day')
    setConfirm(false)
    if (error) toast({ tone: 'error', text: error.message })
    else {
      toast({ tone: 'ok', text: `Day closed — ${data ?? 0} live order(s) cleared` })
      refetch()
    }
  }

  const tiles = [
    { label: 'Orders today', value: String(s.total) },
    { label: 'Live now', value: String(s.live) },
    { label: 'Served', value: String(s.served) },
    { label: 'Cancelled', value: String(s.cancelled) },
    { label: 'Avg. in queue', value: fmtSecs(s.avgQueue), hint: 'Entered → sent to kitchen' },
    { label: 'Avg. prep time', value: fmtSecs(s.avgPrep), hint: 'Kitchen → ready' },
    { label: 'Avg. customer wait', value: fmtSecs(s.avgWait), hint: 'Entered → ready' },
    { label: 'Avg. pickup time', value: fmtSecs(s.avgPickup), hint: 'Ready → collected' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">{t.label}</div>
            <div className="num mt-1 text-4xl font-bold">{t.value}</div>
            {t.hint && <div className="mt-0.5 text-xs text-muted/70">{t.hint}</div>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <HourlyChart data={s.hourly} />
        <div className="card flex flex-col gap-3 p-4">
          <h3 className="font-bold">Quick actions</h3>
          <a href="/status" target="_blank" rel="noreferrer" className="btn-ghost justify-start"><ExternalLink size={16} /> Open TV display</a>
          <a href="/track" target="_blank" rel="noreferrer" className="btn-ghost justify-start"><ExternalLink size={16} /> Open customer tracking page</a>
          <button className="btn-ghost justify-start" onClick={() => window.open(`/qr`, '_blank')}><Printer size={16} /> Print QR poster</button>
          <button className="btn-danger justify-start" onClick={() => setConfirm(true)}><Moon size={16} /> Close day (clear all live orders)</button>
          <div className="mt-auto flex items-center gap-3 rounded-xl bg-bg/50 p-3">
            <div className="rounded-lg bg-white p-1.5"><QRCodeSVG value={trackUrl} size={72} /></div>
            <div className="min-w-0 text-xs text-muted">Customers scan this to track their order<br /><span className="break-all text-ink">{trackUrl}</span></div>
          </div>
        </div>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Close the day?">
        <p className="mb-4 text-sm text-muted">All orders still in Queue, Preparing or Ready will be marked as served and disappear from the TV. Use this at closing time.</p>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setConfirm(false)}>Keep open</button>
          <button className="btn-primary flex-1" onClick={closeDay}>Close day</button>
        </div>
      </Modal>
    </div>
  )
}

/** Orders per hour (IST), single series — bars with hover tooltips. */
function HourlyChart({ data }: { data: number[] }) {
  const [hover, setHover] = useState<number | null>(null)
  // Trim to the trading window (first..last hour with orders), at least 9am–11pm.
  const first = Math.min(9, ...data.map((v, i) => (v ? i : 24)))
  const last = Math.max(23, ...data.map((v, i) => (v ? i : -1)))
  const hours = data.slice(first, last + 1).map((v, i) => ({ h: first + i, v }))
  const max = Math.max(4, ...hours.map((x) => x.v))
  const ticks = [0, Math.round(max / 2), max]
  const label = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'a' : 'p'}`

  return (
    <figure className="card p-4">
      <figcaption className="mb-4 flex items-baseline justify-between">
        <h3 className="font-bold">Orders per hour</h3>
        <span className="text-xs text-muted">Today · IST</span>
      </figcaption>
      <div className="flex h-56 gap-2">
        <div className="flex flex-col justify-between pb-6 text-right text-[11px] text-muted/70">
          {[...ticks].reverse().map((t) => <span key={t}>{t}</span>)}
        </div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
            {ticks.map((t) => <div key={t} className="border-t border-line/60" />)}
          </div>
          <div className="absolute inset-x-0 top-0 bottom-6 flex items-end gap-[2px]">
            {hours.map(({ h, v }) => (
              <div
                key={h}
                className="relative flex h-full flex-1 items-end"
                onMouseEnter={() => setHover(h)}
                onMouseLeave={() => setHover(null)}
                onTouchStart={() => setHover(h)}
              >
                <div
                  className={`w-full rounded-t-[4px] transition-colors ${hover === h ? 'bg-brand-2' : 'bg-brand-2/75'}`}
                  style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0 }}
                />
                {hover === h && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs shadow-xl">
                    <div className="text-muted">{label(h)}–{label((h + 1) % 24)}</div>
                    <div className="font-bold text-ink">{v} order{v === 1 ? '' : 's'}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex gap-[2px] text-[10px] text-muted/70">
            {hours.map(({ h }) => <span key={h} className="flex-1 text-center">{h % 2 === 0 ? label(h) : ''}</span>)}
          </div>
        </div>
      </div>
    </figure>
  )
}
