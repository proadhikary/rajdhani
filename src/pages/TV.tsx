import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Maximize, Volume2, VolumeX } from 'lucide-react'
import { useAds, useBoard, useLiveOrders, useNow, useSettings, useWakeLock } from '../lib/hooks'
import { Announcer, buildMessage, chime, LANG_CODE, loadClip, playBuffer, prefetchClip, sarvamUrl, speak, unlockAudio, type VoiceLang } from '../lib/announce'
import { minutesSince } from '../lib/time'
import { adState, useTakeover } from '../lib/takeover'
import { AdCarousel, FullscreenAd } from '../components/AdCarousel'
import { Logo } from '../components/Logo'
import type { Order, Settings } from '../lib/types'

/** Speak one language: Sarvam clip if enabled, browser voice as fallback. */
async function sayIn(lang: VoiceLang, orderNo: number, s: Settings) {
  if (s.voice_engine === 'sarvam') {
    try {
      await playBuffer(await loadClip(sarvamUrl(orderNo, lang, s.updated_at)))
      return
    } catch (e) {
      console.warn(`[announce] Sarvam (${lang}) failed, using browser voice`, e)
    }
  }
  const code = LANG_CODE[lang]
  await speak(buildMessage(lang === 'hi' ? s.announce_template_hi : s.announce_template, orderNo, code), code)
}

/** Columns so that N numbers fill a panel without overflowing. */
const colsFor = (n: number) => (n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : 6)
const fontFor = (n: number) => (n <= 4 ? 'tv:text-[6.5vw]' : n <= 9 ? 'tv:text-[5vw]' : n <= 16 ? 'tv:text-[3.8vw]' : n <= 25 ? 'tv:text-[3vw]' : 'tv:text-[2.4vw]')

export default function TV() {
  useWakeLock()
  const { orders, loaded, conn } = useLiveOrders()
  const board = useBoard(orders)
  const settings = useSettings()
  const ads = useAds()
  const now = useNow(1000)
  const [soundOn, setSoundOn] = useState(false)
  const [calling, setCalling] = useState<number | null>(null)
  const takeover = useTakeover(ads, now, calling !== null)
  const announcer = useRef(new Announcer())
  const lastCalled = useRef<Map<number, string> | null>(null)
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn

  // Hide ready orders that have been waiting too long (likely already collected).
  const ready = useMemo(() => {
    const limit = settings.ready_display_minutes
    return limit > 0 ? board.ready.filter((o) => minutesSince(o.ready_at, now) < limit) : board.ready
  }, [board.ready, settings.ready_display_minutes, now])
  const preparing = board.preparing
  const slotAds = ads.filter((a) => a.in_rotation !== false && adState(a, now) === 'live')

  // Announce whenever an order becomes ready or is "called again" (called_at changes).
  useEffect(() => {
    if (!loaded) return
    const map = lastCalled.current
    if (!map) {
      lastCalled.current = new Map(orders.filter((o) => o.called_at).map((o) => [o.id, o.called_at!]))
      return
    }
    const fresh: Order[] = []
    for (const o of orders) {
      if (o.status !== 'ready' || !o.called_at || map.get(o.id) === o.called_at) continue
      map.set(o.id, o.called_at)
      if (Date.now() - new Date(o.called_at).getTime() < 3 * 60_000) fresh.push(o)
    }
    fresh.sort((a, b) => a.called_at!.localeCompare(b.called_at!)).forEach((o) => {
      announcer.current.enqueue(async () => {
        const s = settingsRef.current
        setCalling(o.order_no)
        if (soundRef.current && s.announce_enabled) {
          await chime('ready')
          // Indian English first, then Hindi.
          const langs: VoiceLang[] = s.announce_hindi ? ['en', 'hi'] : ['en']
          for (let k = 0; k < s.announce_repeat; k++) {
            for (const [i, lang] of langs.entries()) {
              if (k > 0 || i > 0) await new Promise((r) => setTimeout(r, 600))
              await sayIn(lang, o.order_no, s)
            }
          }
          await new Promise((r) => setTimeout(r, 600))
        } else {
          await new Promise((r) => setTimeout(r, 5000))
        }
        setCalling(null)
      })
    })
  }, [orders, loaded])

  // Pre-load the Sarvam clip while food is cooking so the call is instant.
  useEffect(() => {
    if (!soundOn || settings.voice_engine !== 'sarvam' || !settings.announce_enabled) return
    for (const o of preparing) {
      prefetchClip(sarvamUrl(o.order_no, 'en', settings.updated_at))
      if (settings.announce_hindi) prefetchClip(sarvamUrl(o.order_no, 'hi', settings.updated_at))
    }
  }, [preparing, soundOn, settings.voice_engine, settings.announce_enabled, settings.announce_hindi, settings.updated_at])

  const enableSound = () => {
    unlockAudio()
    setSoundOn(true)
    chime('soft')
  }
  const fullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {})
  const trackUrl = `${window.location.origin}/track`
  const clock = new Date(now).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })

  return (
    // Built for a TV (tv: = large landscape screen); phones get a stacked, scrollable layout.
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-bg text-ink tv:h-screen tv:min-h-0 tv:w-screen tv:overflow-hidden" onClick={() => !soundOn && enableSound()}>
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center justify-between bg-gradient-to-b from-brand/25 to-transparent px-4 tv:h-[11vh] tv:px-[2.5vw]">
        <div className="num text-xl font-bold text-muted tv:text-[2.4vw]">{clock}</div>
        <Logo className="h-11 w-auto tv:h-[9vh]" />
        <div className="flex items-center gap-1 tv:gap-[1vw]">
          {conn !== 'live' && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold tv:px-[1vw] tv:py-[0.4vh] tv:text-[1vw]">RECONNECTING…</span>}
          <button onClick={(e) => { e.stopPropagation(); if (soundOn) setSoundOn(false); else enableSound() }} className="rounded-full p-2 text-muted hover:bg-surface-2 tv:p-[0.6vw]" title="Toggle sound">
            {soundOn ? <Volume2 className="h-6 w-6 tv:h-[2vw] tv:w-[2vw]" /> : <VolumeX className="h-6 w-6 text-red-400 tv:h-[2vw] tv:w-[2vw]" />}
          </button>
          <button onClick={(e) => { e.stopPropagation(); fullscreen() }} className="hidden rounded-full p-[0.6vw] text-muted hover:bg-surface-2 tv:block" title="Full screen">
            <Maximize className="h-[2vw] w-[2vw]" />
          </button>
        </div>
      </header>

      {/* Boards: Ready is on the right on the TV, and on top on phones */}
      <div className="grid gap-3 px-4 pb-3 tv:min-h-0 tv:flex-1 tv:grid-cols-[1fr_1.15fr] tv:gap-[1.5vw] tv:px-[2.5vw] tv:pb-[1.5vh]">
        <Board title="Ready" subtitle="Please collect" tone="ready" orders={ready} highlight={calling} />
        <Board title="Preparing" subtitle="Being cooked" tone="prep" orders={preparing} />
      </div>

      {/* Ads + QR (on a phone, a link to tracking replaces the QR code) */}
      <div className="grid gap-3 px-4 pb-3 tv:h-[31vh] tv:pb-0 tv:shrink-0 tv:grid-cols-[1fr_auto] tv:gap-[1.5vw] tv:px-[2.5vw]">
        <a href="/track" onClick={(e) => e.stopPropagation()} className="btn-primary h-12 text-base tv:hidden">Track my order</a>
        <div className="aspect-video overflow-hidden rounded-2xl border border-line tv:aspect-auto tv:rounded-[1.2vw]">
          {/* Paused behind a full-screen ad, so the TV never plays two videos at once */}
          <AdCarousel ads={takeover.ad ? [] : slotAds} tagline={settings.tagline} />
        </div>
        <div className="hidden w-[17vw] flex-col items-center justify-center rounded-[1.2vw] border border-line bg-surface p-[1vw] text-center tv:flex">
          <div className="rounded-[0.8vw] bg-white p-[0.7vw]">
            <QRCodeSVG value={trackUrl} className="h-[17vh] w-[17vh]" level="M" />
          </div>
          <div className="mt-[1vh] text-[1.15vw] font-bold leading-tight">Scan to track<br />your order</div>
        </div>
      </div>

      {/* Ticker */}
      <div className="mt-auto flex h-10 shrink-0 items-center overflow-hidden bg-brand-2 text-bg tv:mt-[1.2vh] tv:h-[5vh]">
        <div className="flex whitespace-nowrap text-base font-bold tv:text-[1.5vw]" style={{ animation: 'marquee 40s linear infinite' }}>
          {[0, 1].map((k) => (
            <span key={k} className="px-[3vw]">
              {settings.ticker} &nbsp;★&nbsp; {settings.store_name} | {settings.tagline} &nbsp;★&nbsp; {settings.ticker} &nbsp;★&nbsp; {settings.store_name} | {settings.tagline} &nbsp;★
            </span>
          ))}
        </div>
      </div>

      {/* Full-screen ad: sits below the now-calling overlay, so orders always win */}
      {takeover.ad && <FullscreenAd key={takeover.ad.id} ad={takeover.ad} ready={ready.map((o) => o.order_no)} onDone={takeover.done} />}

      {/* Now-calling overlay */}
      {calling !== null && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-black/80 px-4 text-center backdrop-blur-sm">
          <div className="text-xl font-bold uppercase tracking-[0.3em] text-ready tv:text-[3vw]">Now serving</div>
          <div className="num anim-pop anim-flash my-6 rounded-3xl border-4 border-ready bg-ready/15 px-10 text-[32vw] font-extrabold leading-[1.05] text-white tv:my-[2vh] tv:rounded-[3vw] tv:border-[0.5vw] tv:px-[6vw] tv:text-[22vw]">
            {calling}
          </div>
          <div className="text-base font-semibold text-white/80 tv:text-[2.2vw]">Please collect your order from the counter</div>
        </div>
      )}

      {/* Sound unlock hint (browsers block audio until the screen is clicked once) */}
      {!soundOn && (
        <div className="fixed bottom-14 left-1/2 z-10 -translate-x-1/2 animate-pulse whitespace-nowrap rounded-full border border-brand-2/50 bg-black/80 px-4 py-2 text-sm font-semibold text-brand-2 tv:absolute tv:bottom-auto tv:left-[30vw] tv:top-[65vh] tv:px-[2vw] tv:py-[1vh] tv:text-[1.2vw]">
          <span className="tv:hidden">Tap to turn on voice announcements</span>
          <span className="hidden tv:inline">Click anywhere to enable voice announcements</span>
        </div>
      )}
    </div>
  )
}

function Board({ title, subtitle, tone, orders, highlight }: {
  title: string
  subtitle: string
  tone: 'ready' | 'prep'
  orders: Order[]
  highlight?: number | null
}) {
  const n = orders.length
  const isReady = tone === 'ready'
  return (
    <section className={`${isReady ? 'tv:order-last' : ''} flex min-h-0 flex-col overflow-hidden rounded-2xl border-2 tv:rounded-[1.2vw] ${isReady ? 'border-ready/60 bg-ready/[0.07]' : 'border-prep/50 bg-prep/[0.06]'}`}>
      <div className={`flex items-baseline justify-between px-4 py-2 tv:px-[1.5vw] tv:py-[1vh] ${isReady ? 'bg-ready text-black' : 'bg-prep text-black'}`}>
        <h2 className="font-display text-3xl font-extrabold uppercase leading-none tracking-wide tv:text-[3.2vw]">{title}</h2>
        <span className="text-xs font-semibold uppercase tracking-widest opacity-75 tv:text-[1.3vw]">{subtitle}</span>
      </div>
      {n > 0 && (
        <div
          className="grid min-h-0 flex-1 grid-cols-4 content-start gap-2 p-3 sm:grid-cols-5 sm:gap-3 tv:grid-cols-[repeat(var(--cols),minmax(0,1fr))] tv:gap-[1vw] tv:p-[1.2vw]"
          style={{ '--cols': colsFor(n) } as CSSProperties}
        >
          {orders.map((o) => (
            <div
              key={o.id}
              className={`num anim-pop flex items-center justify-center rounded-xl border-2 py-1.5 text-4xl font-bold leading-[1.15] sm:py-3 sm:text-6xl tv:rounded-[0.9vw] tv:py-[0.6vh] ${fontFor(n)} ${
                isReady
                  ? `border-ready bg-ready/20 text-white ${highlight === o.order_no ? 'anim-flash' : ''}`
                  : 'border-prep/50 bg-surface text-amber-100'
              }`}
            >
              {o.order_no}
            </div>
          ))}
        </div>
      )}
      {!n && (
        <div className="flex flex-1 items-center justify-center py-8 text-sm text-muted/60 tv:py-0 tv:pb-[8vh] tv:text-[1.6vw]">
          {isReady ? 'Orders will appear here when ready' : 'No orders in the kitchen'}
        </div>
      )}
    </section>
  )
}
