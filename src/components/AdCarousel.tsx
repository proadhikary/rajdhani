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
          <Logo className="mx-auto h-[13vh] w-auto" />
          <div className="mt-[1vh] text-[1.6vw] font-semibold uppercase tracking-[0.3em] text-brand-2">{tagline}</div>
        </div>
      </div>
    )
  }

  return (
    <div key={ad.id} className="anim-up relative h-full w-full overflow-hidden bg-black">
      {ad.kind === 'image' && ad.media_url && <img src={ad.media_url} alt={ad.title} className="h-full w-full object-cover" />}
      {ad.kind === 'video' && ad.media_url && (youtubeId(ad.media_url) ? (
        <YouTubeAd videoId={youtubeId(ad.media_url)!} loop={ads.length === 1} onDone={next} />
      ) : (
        <video src={ad.media_url} className="h-full w-full object-contain" autoPlay muted playsInline loop={ads.length === 1} onEnded={next} onError={next} />
      ))}
      {ad.kind === 'text' && (
        <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-brand via-red-800 to-bg px-[4vw] text-center">
          <div className="font-display text-[4.5vw] font-extrabold uppercase leading-none text-brand-2 drop-shadow">{ad.title}</div>
          {ad.body && <div className="mt-[1.5vh] max-w-[70vw] text-[1.7vw] font-medium text-white/90">{ad.body}</div>}
        </div>
      )}
      {ad.kind === 'image' && ad.title && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-[2vw] pb-[1.5vh] pt-[6vh]">
          <div className="font-display text-[2.6vw] font-bold uppercase leading-none text-white">{ad.title}</div>
          {ad.body && <div className="text-[1.2vw] text-white/80">{ad.body}</div>}
        </div>
      )}
      {ads.length > 1 && (
        <div className="absolute right-[1vw] top-[1vh] flex gap-[0.4vw]">
          {ads.map((a, j) => <span key={a.id} className={`h-[0.6vh] rounded-full transition-all ${j === i % ads.length ? 'w-[2vw] bg-white' : 'w-[0.6vw] bg-white/40'}`} />)}
        </div>
      )}
    </div>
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
