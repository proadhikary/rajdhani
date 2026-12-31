export const minutesSince = (iso: string | null, now = Date.now()) =>
  iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000)) : 0

export const fmtDuration = (fromIso: string | null, toIso: string | null) => {
  if (!fromIso || !toIso) return '—'
  const s = Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 1000)
  if (s < 0) return '—'
  const m = Math.floor(s / 60)
  return m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`
}

export const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'

const IST_MS = 330 * 60_000
const DAY_MS = 86_400_000

/** When the current business day began (ms). A new day starts at `resetHour` IST. */
export const businessDayStart = (resetHour: number, now = Date.now()) => {
  const shifted = now + IST_MS - resetHour * 3600_000
  return shifted - (shifted % DAY_MS) - IST_MS + resetHour * 3600_000
}

/** The current business day as YYYY-MM-DD (matches orders.business_date). */
export const businessDate = (resetHour: number, now = Date.now()) =>
  new Date(businessDayStart(resetHour, now) + IST_MS).toISOString().slice(0, 10)
