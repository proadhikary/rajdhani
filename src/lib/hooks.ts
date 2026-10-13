import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { DEFAULT_SETTINGS, type Ad, type Order, type Settings } from './types'

export type ConnState = 'connecting' | 'live' | 'offline'

const WINDOW_HOURS = 16

let channelSeq = 0
const uniqueName = (base: string) => `${base}-${++channelSeq}-${Math.random().toString(36).slice(2, 7)}`

/**
 * Live view of today's orders (all live orders + anything from the last 16h),
 * kept in sync through Supabase Realtime with a periodic safety refetch.
 */
export function useLiveOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loaded, setLoaded] = useState(false)
  const [conn, setConn] = useState<ConnState>('connecting')

  const refetch = useCallback(async () => {
    const since = new Date(Date.now() - WINDOW_HOURS * 3600_000).toISOString()
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .or(`status.in.(queued,preparing,ready),created_at.gte.${since}`)
      .order('created_at', { ascending: true })
      .limit(2000)
    if (!error && data) {
      setOrders(data as Order[])
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    let channel: RealtimeChannel | null = null
    const subscribe = () => {
      channel = supabase
        .channel(uniqueName('orders'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
          setOrders((prev) => {
            if (payload.eventType === 'DELETE') {
              const id = (payload.old as Partial<Order>).id
              return prev.filter((o) => o.id !== id)
            }
            const row = payload.new as Order
            const i = prev.findIndex((o) => o.id === row.id)
            if (i === -1) return [...prev, row]
            // Ignore stale events arriving out of order.
            if (prev[i].updated_at > row.updated_at) return prev
            const next = prev.slice()
            next[i] = row
            return next
          })
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setConn('live')
            refetch()
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConn('offline')
          }
        })
    }
    subscribe()

    const onVisible = () => document.visibilityState === 'visible' && refetch()
    const onOnline = () => {
      refetch()
      if (channel) supabase.removeChannel(channel)
      subscribe()
    }
    const onOffline = () => setConn('offline')
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    const poll = window.setInterval(refetch, 30_000)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.clearInterval(poll)
      if (channel) supabase.removeChannel(channel)
    }
  }, [refetch])

  return { orders, setOrders, loaded, conn, refetch }
}

/** Orders grouped by status. Queue/preparing oldest first, ready newest first. */
export function useBoard(orders: Order[]) {
  return useMemo(() => {
    const by = (s: Order['status']) => orders.filter((o) => o.status === s)
    const t = (o: Order, k: keyof Order) => new Date((o[k] as string) ?? o.created_at).getTime()
    return {
      queued: by('queued').sort((a, b) => t(a, 'created_at') - t(b, 'created_at')),
      preparing: by('preparing').sort((a, b) => t(a, 'preparing_at') - t(b, 'preparing_at')),
      ready: by('ready').sort((a, b) => t(b, 'ready_at') - t(a, 'ready_at')),
      served: by('served').sort((a, b) => t(b, 'served_at') - t(a, 'served_at')),
    }
  }, [orders])
}

function useRealtimeTable<T>(table: string, load: () => Promise<T>, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    let alive = true
    const run = () => loadRef.current().then((v) => alive && setValue(v))
    run()
    const ch = supabase
      .channel(uniqueName(table))
      .on('postgres_changes', { event: '*', schema: 'public', table }, run)
      .subscribe()
    const poll = window.setInterval(run, 5 * 60_000)
    return () => {
      alive = false
      window.clearInterval(poll)
      supabase.removeChannel(ch)
    }
  }, [table])
  return value
}

export function useSettings() {
  return useRealtimeTable<Settings>(
    'settings',
    async () => {
      const { data } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle()
      return { ...DEFAULT_SETTINGS, ...(data ?? {}) } as Settings
    },
    DEFAULT_SETTINGS,
  )
}

export function useAds(includeInactive = false) {
  return useRealtimeTable<Ad[]>(
    'ads',
    async () => {
      let q = supabase.from('ads').select('*').order('sort').order('id')
      if (!includeInactive) q = q.eq('active', true)
      const { data } = await q
      return (data ?? []) as Ad[]
    },
    [],
  )
}

/** Re-render every `ms` (for clocks and "waiting X min" labels). */
export function useNow(ms = 15_000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}

/** Keep the screen awake on tablets / TVs where supported. */
export function useWakeLock() {
  useEffect(() => {
    type Sentinel = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }
    if (!nav.wakeLock) return
    let lock: Sentinel | null = null
    const acquire = () => {
      if (document.visibilityState === 'visible') nav.wakeLock!.request('screen').then((l) => (lock = l)).catch(() => {})
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      document.removeEventListener('visibilitychange', acquire)
      lock?.release().catch(() => {})
    }
  }, [])
}
