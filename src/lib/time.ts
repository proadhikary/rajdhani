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

/** Today's date in IST as YYYY-MM-DD. */
export const todayIST = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
