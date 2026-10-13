import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Maximize, Volume2, VolumeX } from 'lucide-react'
import { useAds, useBoard, useLiveOrders, useNow, useSettings, useWakeLock } from '../lib/hooks'
import { Announcer, buildMessage, chime, LANG_CODE, loadClip, playBuffer, prefetchClip, sarvamUrl, speak, unlockAudio, type VoiceLang } from '../lib/announce'
import { minutesSince } from '../lib/time'
import { AdCarousel } from '../components/AdCarousel'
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
const fontFor = (n: number) => (n <= 4 ? 'text-[6.5vw]' : n <= 9 ? 'text-[5vw]' : n <= 16 ? 'text-[3.8vw]' : n <= 25 ? 'text-[3vw]' : 'text-[2.4vw]')

export default function TV() {
  useWakeLock()
  const { orders, loaded, conn } = useLiveOrders()
  const board = useBoard(orders)
  const settings = useSettings()
  const ads = useAds()
  const now = useNow(1000)
  const [soundOn, setSoundOn] = useState(false)
  const [calling, setCalling] = useState<number | null>(null)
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
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-bg text-ink" onClick={() => !soundOn && enableSound()}>
      {/* Header */}
      <header className="flex h-[11vh] shrink-0 items-center justify-between bg-gradient-to-b from-brand/25 to-transparent px-[2.5vw]">
        <div className="num text-[2.4vw] font-bold text-muted">{clock}</div>
        <Logo className="h-[9vh] w-auto" />
        <div className="flex items-center gap-[1vw]">
          {conn !== 'live' && <span className="rounded-full bg-red-600 px-[1vw] py-[0.4vh] text-[1vw] font-bold">RECONNECTING…</span>}
          <button onClick={(e) => { e.stopPropagation(); if (soundOn) setSoundOn(false); else enableSound() }} className="rounded-full p-[0.6vw] text-muted hover:bg-surface-2" title="Toggle sound">
            {soundOn ? <Volume2 className="h-[2vw] w-[2vw]" /> : <VolumeX className="h-[2vw] w-[2vw] text-red-400" />}
          </button>
          <button onClick={(e) => { e.stopPropagation(); fullscreen() }} className="rounded-full p-[0.6vw] text-muted hover:bg-surface-2" title="Full screen">
            <Maximize className="h-[2vw] w-[2vw]" />
          </button>
        </div>
      </header>

      {/* Boards */}
      <div className="grid min-h-0 flex-1 grid-cols-[1.15fr_1fr] gap-[1.5vw] px-[2.5vw] pb-[1.5vh]">
        <Board title="Ready" subtitle="Please collect" tone="ready" orders={ready} highlight={calling} />
        <Board title="Preparing" subtitle="Being cooked" tone="prep" orders={preparing} />
      </div>

      {/* Ads + QR */}
      <div className="grid h-[31vh] shrink-0 grid-cols-[1fr_auto] gap-[1.5vw] px-[2.5vw]">
        <div className="overflow-hidden rounded-[1.2vw] border border-line">
          <AdCarousel ads={ads} tagline={settings.tagline} />
        </div>
        <div className="flex w-[17vw] flex-col items-center justify-center rounded-[1.2vw] border border-line bg-surface p-[1vw] text-center">
          <div className="rounded-[0.8vw] bg-white p-[0.7vw]">
            <QRCodeSVG value={trackUrl} className="h-[17vh] w-[17vh]" level="M" />
          </div>
          <div className="mt-[1vh] text-[1.15vw] font-bold leading-tight">Scan to track<br />your order</div>
        </div>
      </div>

      {/* Ticker */}
      <div className="mt-[1.2vh] flex h-[5vh] shrink-0 items-center overflow-hidden bg-brand-2 text-bg">
        <div className="flex whitespace-nowrap text-[1.5vw] font-bold" style={{ animation: 'marquee 40s linear infinite' }}>
          {[0, 1].map((k) => (
            <span key={k} className="px-[3vw]">
              {settings.ticker} &nbsp;★&nbsp; {settings.store_name} | {settings.tagline} &nbsp;★&nbsp; {settings.ticker} &nbsp;★&nbsp; {settings.store_name} | {settings.tagline} &nbsp;★
            </span>
          ))}
        </div>
      </div>

      {/* Now-calling overlay */}
      {calling !== null && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="text-[3vw] font-bold uppercase tracking-[0.3em] text-ready">Now serving</div>
          <div className="num anim-pop anim-flash my-[2vh] rounded-[3vw] border-[0.5vw] border-ready bg-ready/15 px-[6vw] text-[22vw] font-extrabold leading-[1.05] text-white">
            {calling}
          </div>
          <div className="text-[2.2vw] font-semibold text-white/80">Please collect your order from the counter</div>
        </div>
      )}

      {/* Sound unlock hint (browsers block audio until the screen is clicked once) */}
      {!soundOn && (
        <div className="absolute top-[65vh] left-[30vw] z-10 -translate-x-1/2 animate-pulse rounded-full border border-brand-2/50 bg-black/80 px-[2vw] py-[1vh] text-[1.2vw] font-semibold text-brand-2">
          Click anywhere to enable voice announcements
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
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-[1.2vw] border-2 ${isReady ? 'border-ready/60 bg-ready/[0.07]' : 'border-prep/50 bg-prep/[0.06]'}`}>
      <div className={`flex items-baseline justify-between px-[1.5vw] py-[1vh] ${isReady ? 'bg-ready text-black' : 'bg-prep text-black'}`}>
        <h2 className="font-display text-[3.2vw] font-extrabold uppercase leading-none tracking-wide">{title}</h2>
        <span className="text-[1.3vw] font-semibold uppercase tracking-widest opacity-75">{subtitle}</span>
      </div>
      {n > 0 && <div className="grid min-h-0 flex-1 content-start gap-[1vw] p-[1.2vw]" style={{ gridTemplateColumns: `repeat(${colsFor(n)}, minmax(0, 1fr))` }}>
        {orders.map((o) => (
          <div
            key={o.id}
            className={`num anim-pop flex items-center justify-center rounded-[0.9vw] border-2 py-[0.6vh] font-bold leading-[1.15] ${fontFor(n)} ${
              isReady
                ? `border-ready bg-ready/20 text-white ${highlight === o.order_no ? 'anim-flash' : ''}`
                : 'border-prep/50 bg-surface text-amber-100'
            }`}
          >
            {o.order_no}
          </div>
        ))}
      </div>}
      {!n && (
        <div className="flex flex-1 items-center justify-center pb-[8vh] text-[1.6vw] text-muted/60">
          {isReady ? 'Orders will appear here when ready' : 'No orders in the kitchen'}
        </div>
      )}
    </section>
  )
}
