import type { ConnState } from '../lib/hooks'

export function ConnBadge({ conn, compact = false }: { conn: ConnState; compact?: boolean }) {
  const map = {
    live: { dot: 'bg-ready', text: 'Live' },
    connecting: { dot: 'bg-prep animate-pulse', text: 'Connecting' },
    offline: { dot: 'bg-danger animate-pulse', text: 'Offline — retrying' },
  }[conn]
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-muted">
      <span className={`h-2 w-2 rounded-full ${map.dot}`} />
      {!compact && map.text}
    </span>
  )
}
