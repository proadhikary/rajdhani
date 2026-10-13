import type { Order } from '../../lib/types'

const secs = (a: string | null, b: string | null) =>
  a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 1000 : null

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null && x >= 0)
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
}

export const fmtSecs = (s: number | null) => {
  if (s === null) return '—'
  const m = Math.floor(s / 60)
  return m ? `${m}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${Math.round(s)}s`
}

export function computeStats(orders: Order[]) {
  const valid = orders.filter((o) => o.status !== 'cancelled')
  const hourly = Array.from({ length: 24 }, () => 0)
  for (const o of valid) {
    const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(o.created_at)))
    hourly[h % 24]++
  }
  return {
    total: valid.length,
    served: orders.filter((o) => o.status === 'served').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
    live: orders.filter((o) => ['queued', 'preparing', 'ready'].includes(o.status)).length,
    avgQueue: avg(valid.map((o) => secs(o.created_at, o.preparing_at))),
    avgPrep: avg(valid.map((o) => secs(o.preparing_at, o.ready_at))),
    avgWait: avg(valid.map((o) => secs(o.created_at, o.ready_at))),
    avgPickup: avg(valid.map((o) => secs(o.ready_at, o.served_at))),
    hourly,
  }
}
