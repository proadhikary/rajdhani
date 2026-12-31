import { useEffect, useRef, useState } from 'react'
import type { Ad } from '../lib/types'
import { loadYouTubeApi, youtubeId, youtubeThumb, type YTPlayer } from '../lib/youtube'
import { Logo } from './Logo'

/** Rotating advertisement slot for the TV. Falls back to a branded slide. */
export function AdCarousel({ ads, tagline }: { ads: Ad[]; tagline: string }) {
  const [i, setI] = useState(0)
  const ad = ads.length ? ads[i % ads.length] : null

  useEffect(() => {
    if (ads.length <= 1) return
    // Every slide gets at most duration_s; videos may also end earlier (onEnded → next).
    const t = window.setTimeout(() => setI((x) => (x + 1) % ads.length), (ad?.duration_s ?? 10) * 1000)
    return () => window.clearTimeout(t)
  }, [i, ads.length, ad?.duration_s])

  const next = () => ads.length > 1 && setI((x) => (x + 1) % ads.length)

  if (!ad) {
    return (
      <div className="relative flex h-full items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,rgb(227_38_47/0.35),transparent_70%)]">
        <div className="text-center">
          <Logo className="mx-auto h-16 w-auto tv:h-[13vh]" />
          <div className="mt-2 text-xs font-semibold uppercase tracking-[0.3em] tv:mt-[1vh] tv:text-[1.6vw] text-brand-2">{tagline}</div>
        </div>
      </div>
    )
  }

  return (
    <div key={ad.id} className="anim-up relative h-full w-full overflow-hidden bg-black">
      <AdMedia ad={ad} loop={ads.length === 1} onDone={next} />
      {ads.length > 1 && (
        <div className="absolute right-2 top-2 flex gap-1 tv:right-[1vw] tv:top-[1vh] tv:gap-[0.4vw]">
          {ads.map((a, j) => <span key={a.id} className={`h-1 rounded-full tv:h-[0.6vh] transition-all ${j === i % ads.length ? 'w-5 bg-white tv:w-[2vw]' : 'w-1.5 bg-white/40 tv:w-[0.6vw]'}`} />)}
        </div>
      )}
    </div>
  )
}

/** Covers the whole TV. Ready numbers stay visible in a strip at the bottom. */
export function FullscreenAd({ ad, ready, onDone }: { ad: Ad; ready: number[]; onDone: () => void }) {
  return (
    <div className="anim-up fixed inset-0 z-[15] flex flex-col bg-black">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AdMedia ad={ad} full loop={false} onDone={onDone} />
      </div>
      {ready.length > 0 && (
        <div className="flex h-[10vh] shrink-0 items-center gap-[1.5vw] overflow-hidden bg-ready px-[2vw] text-black">
          <span className="font-display text-[2.6vw] font-extrabold uppercase">Ready</span>
          {ready.map((n) => <span key={n} className="num shrink-0 rounded-[0.6vw] bg-black/85 px-[1.2vw] text-[2.8vw] font-bold leading-[1.3] text-white">{n}</span>)}
        </div>
      )}
    </div>
  )
}

function AdMedia({ ad, full = false, loop, onDone }: { ad: Ad; full?: boolean; loop: boolean; onDone: () => void }) {
  const yt = ad.kind === 'video' ? youtubeId(ad.media_url) : null
  return (
    <>
      {ad.kind === 'image' && ad.media_url && (full ? (
        // Never crop an offer: show the whole image over a blurred copy of itself.
        <>
          <img src={ad.media_url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
          <img src={ad.media_url} alt={ad.title} className="relative h-full w-full object-contain" onError={onDone} />
        </>
      ) : (
        <img src={ad.media_url} alt={ad.title} className="h-full w-full object-cover" />
      ))}
      {ad.kind === 'video' && ad.media_url && (yt ? (
        <YouTubeAd videoId={yt} loop={loop} onDone={onDone} />
      ) : (
        <video src={ad.media_url} className="h-full w-full object-contain" autoPlay muted playsInline loop={loop} onEnded={onDone} onError={onDone} />
      ))}
      {ad.kind === 'text' && (
        <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-brand via-red-800 to-bg px-4 text-center tv:px-[4vw]">
          <div className={`font-display text-4xl font-extrabold ${full ? 'tv:text-[10vw]' : 'tv:text-[4.5vw]'} uppercase leading-none text-brand-2 drop-shadow`}>{ad.title}</div>
          {ad.body && <div className={`mt-2 text-sm font-medium ${full ? 'tv:mt-[4vh] tv:max-w-[80vw] tv:text-[3.4vw]' : 'tv:mt-[1.5vh] tv:max-w-[70vw] tv:text-[1.7vw]'} text-white/90`}>{ad.body}</div>}
        </div>
      )}
      {ad.kind === 'image' && ad.title && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-8 tv:px-[2vw] tv:pb-[1.5vh] tv:pt-[6vh]">
          <div className={`font-display text-xl font-bold uppercase ${full ? 'tv:text-[5vw]' : 'tv:text-[2.6vw]'} leading-none text-white`}>{ad.title}</div>
          {ad.body && <div className={`text-xs text-white/80 ${full ? 'tv:text-[2.2vw]' : 'tv:text-[1.2vw]'}`}>{ad.body}</div>}
        </div>
      )}
    </>
  )
}

/**
 * Muted, chrome-less YouTube player. Muted because browsers only autoplay
 * muted video, and the TV's audio is reserved for order announcements.
 */
function YouTubeAd({ videoId, loop, onDone }: { videoId: string; loop: boolean; onDone: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    let player: YTPlayer | null = null
    let cancelled = false
    const el = document.createElement('div')
    host.current?.appendChild(el)
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        player = new YT.Player(el, {
          videoId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, disablekb: 1, fs: 0 },
          events: {
            onReady: (e) => { e.target.mute(); e.target.playVideo() },
            onStateChange: (e) => {
              if (e.data !== YT.PlayerState.ENDED) return
              if (loop) { e.target.seekTo(0, true); e.target.playVideo() } else done.current()
            },
            // 2/5/100/101/150/153: bad id, not found, or embedding disabled → skip it.
            onError: () => done.current(),
          },
        })
      })
      .catch(() => !cancelled && done.current())
    return () => {
      cancelled = true
      try { player?.destroy() } catch { /* already gone */ }
      el.remove()
    }
  }, [videoId, loop])

  // Video is sized to 16:9 and centred; a blurred thumbnail fills the wide ad slot.
  // pointer-events-none: clicks fall through to the TV (needed to unlock sound).
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
      <img src={youtubeThumb(videoId)} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div ref={host} className="aspect-video h-full max-w-full shadow-2xl [&>iframe]:h-full [&>iframe]:w-full" />
      </div>
    </div>
  )
}
