import { useCallback, useEffect, useRef, useState } from 'react'
import type { Ad } from './types'

const MIN = 60_000
const IST_MS = 330 * MIN
/** Same breakpoint as the `tv:` variant: phones never get full-screen ads. */
const TV_QUERY = '(min-width: 48rem) and (orientation: landscape)'

export type AdState = 'hidden' | 'scheduled' | 'ended' | 'live'

export function adState(ad: Ad, now: number): AdState {
  if (!ad.active) return 'hidden'
  if (ad.ends_at && now >= Date.parse(ad.ends_at)) return 'ended'
  if (ad.starts_at && now < Date.parse(ad.starts_at)) return 'scheduled'
  return 'live'
}

/**
 * The latest moment (ms) this ad was due to go full screen, or null if never.
 * Counted from its start time, so a New Year wish starting at 00:00 appears
 * at exactly 00:00. Without a start time it follows the clock (IST).
 */
export function lastDue(ad: Ad, now: number): number | null {
  if (!ad.fullscreen_every_min) return null
  const every = ad.fullscreen_every_min * MIN
  const anchor = ad.starts_at ? Date.parse(ad.starts_at) : -IST_MS
  return anchor + Math.floor((now - anchor) / every) * every
}

/**
 * Decides which ad (if any) should cover the TV right now. Ads due together
 * play one after another; none starts while `hold` is true (an order is being called).
 */
export function useTakeover(ads: Ad[], now: number, hold: boolean) {
  const [queue, setQueue] = useState<number[]>([])
  const [playing, setPlaying] = useState<{ id: number } | null>(null)
  const lastTick = useRef(now)
  const seen = useRef(new Map<number, string | null>())

  useEffect(() => {
    const due: number[] = []
    for (const ad of ads) {
      // "Show now" is noticed as a change, so device clocks needn't agree
      // and reloading the TV doesn't replay an old request.
      const requested = seen.current.has(ad.id) && !!ad.fullscreen_at && seen.current.get(ad.id) !== ad.fullscreen_at
      seen.current.set(ad.id, ad.fullscreen_at)
      if (adState(ad, now) !== 'live') continue
      const at = lastDue(ad, now)
      // Skip slots missed by over a minute (e.g. the TV was asleep).
      if (requested || (at !== null && at > Math.max(lastTick.current, now - MIN))) due.push(ad.id)
    }
    lastTick.current = now
    if (due.length && window.matchMedia(TV_QUERY).matches) {
      setQueue((q) => [...q, ...due.filter((id) => !q.includes(id))])
    }
  }, [ads, now])

  useEffect(() => {
    if (playing || hold || !queue.length) return
    setPlaying({ id: queue[0] })
    setQueue(queue.slice(1))
  }, [playing, hold, queue])

  const done = useCallback(() => setPlaying(null), [])
  // Hidden, deleted or expired while on screen → stop.
  const ad = playing ? ads.find((a) => a.id === playing.id && adState(a, now) === 'live') ?? null : null
  const seconds = ad?.duration_s
  useEffect(() => {
    if (!playing) return
    if (seconds === undefined) return done()
    const t = window.setTimeout(done, seconds * 1000)
    return () => window.clearTimeout(t)
  }, [playing, seconds, done])

  return { ad, done }
}
