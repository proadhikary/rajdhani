/** Extract the video id from any common YouTube URL (watch, youtu.be, shorts, embed, live). */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '')
    if (host === 'youtu.be') return clean(u.pathname.slice(1))
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.searchParams.get('v')) return clean(u.searchParams.get('v')!)
      const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/)
      if (m) return clean(m[2])
    }
  } catch {
    /* not a URL */
  }
  return null
}

const clean = (id: string) => (/^[\w-]{11}$/.test(id) ? id : null)

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

// ---- Minimal typings + loader for the YouTube IFrame Player API ----------
export interface YTPlayer {
  destroy(): void
  playVideo(): void
  seekTo(s: number, allowSeekAhead: boolean): void
  mute(): void
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: {
    videoId: string
    width?: string
    height?: string
    host?: string
    playerVars?: Record<string, string | number>
    events?: {
      onReady?: (e: { target: YTPlayer }) => void
      onStateChange?: (e: { data: number; target: YTPlayer }) => void
      onError?: (e: { data: number }) => void
    }
  }) => YTPlayer
  PlayerState: { ENDED: number }
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let apiPromise: Promise<YTNamespace> | null = null
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prev?.()
        resolve(window.YT!)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.onerror = () => {
        apiPromise = null
        reject(new Error('Could not load YouTube'))
      }
      document.head.appendChild(s)
    })
  }
  return apiPromise
}
