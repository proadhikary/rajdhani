/**
 * Audio announcements for the TV: a two-tone chime followed by a spoken
 * message ("Order number 103 ..."). Browsers only allow audio after a user
 * gesture, so the TV shows a one-time "tap to start" overlay that calls unlock().
 */

let ctx: AudioContext | null = null

export function unlockAudio() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!ctx && AC) ctx = new AC()
  ctx?.resume()
  // Prime speech synthesis on iOS/Safari.
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  }
}

export const audioUnlocked = () => ctx?.state === 'running'

export function chime(kind: 'ready' | 'soft' = 'ready'): Promise<void> {
  if (!ctx) return Promise.resolve()
  const notes = kind === 'ready' ? [880, 1174.66, 1567.98] : [660, 880]
  const start = ctx.currentTime + 0.05
  notes.forEach((freq, i) => {
    const t = start + i * 0.22
    const osc = ctx!.createOscillator()
    const gain = ctx!.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
    osc.connect(gain).connect(ctx!.destination)
    osc.start(t)
    osc.stop(t + 1)
  })
  return new Promise((r) => setTimeout(r, notes.length * 220 + 700))
}

function pickVoice(lang: string) {
  const voices = window.speechSynthesis.getVoices()
  const base = lang.split('-')[0]
  return (
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.replace('_', '-') === lang) ??
    voices.find((v) => v.lang.startsWith(base)) ??
    null
  )
}

/** Read digits one by one ("one zero three") so numbers are unambiguous. */
export function spellNumber(n: number, lang: string) {
  const digits = String(n).split('')
  if (lang.startsWith('hi')) {
    const hi = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ']
    return digits.map((d) => hi[+d]).join(' ')
  }
  return digits.join(' ')
}

export function speak(text: string, lang: string): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = 0.9
    u.pitch = 1
    const v = pickVoice(lang)
    if (v) u.voice = v
    const done = () => resolve()
    u.onend = done
    u.onerror = done
    // Safety net: some browsers never fire onend.
    setTimeout(done, 12_000)
    window.speechSynthesis.speak(u)
  })
}

export function buildMessage(template: string, orderNo: number, lang: string) {
  return template.replaceAll('{n}', `${orderNo}`).replaceAll('{digits}', spellNumber(orderNo, lang))
}

/** Sequential announcement queue so overlapping calls never talk over each other. */
export class Announcer {
  private queue: Array<() => Promise<void>> = []
  private running = false

  enqueue(job: () => Promise<void>) {
    this.queue.push(job)
    if (!this.running) this.run()
  }

  private async run() {
    this.running = true
    while (this.queue.length) {
      const job = this.queue.shift()!
      try {
        await job()
      } catch {
        /* keep going */
      }
    }
    this.running = false
  }
}

// ---------------------------------------------------------------------------
// Sarvam AI voice (via the /api/announce Netlify Function)
// ---------------------------------------------------------------------------

const bufferCache = new Map<string, Promise<AudioBuffer>>()

export type VoiceLang = 'en' | 'hi'
export const LANG_CODE: Record<VoiceLang, string> = { en: 'en-IN', hi: 'hi-IN' }

export const sarvamUrl = (orderNo: number, lang: VoiceLang, version: string) =>
  `/api/announce?n=${orderNo}&lang=${lang}&v=${encodeURIComponent(version)}`

async function fetchBuffer(input: string, init?: RequestInit): Promise<AudioBuffer> {
  if (!ctx) throw new Error('Audio is locked')
  const res = await fetch(input, init)
  if (!res.ok) {
    const msg = await res.json().then((j) => j.error).catch(() => res.statusText)
    throw new Error(`Voice: ${msg}`)
  }
  return ctx.decodeAudioData(await res.arrayBuffer())
}

/** Download + decode a clip once; later calls reuse it. Failures are not cached. */
export function loadClip(url: string): Promise<AudioBuffer> {
  let p = bufferCache.get(url)
  if (!p) {
    p = fetchBuffer(url)
    p.catch(() => bufferCache.delete(url))
    bufferCache.set(url, p)
    if (bufferCache.size > 200) bufferCache.delete(bufferCache.keys().next().value!)
  }
  return p
}

/** Warm the cache, e.g. when an order starts preparing, so "ready" plays instantly. */
export function prefetchClip(url: string) {
  if (ctx) loadClip(url).catch(() => {})
}

export function playBuffer(buf: AudioBuffer): Promise<void> {
  return new Promise((resolve) => {
    if (!ctx) return resolve()
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.connect(ctx.destination)
    src.onended = () => resolve()
    src.start()
    setTimeout(resolve, buf.duration * 1000 + 1500)
  })
}

/** Admin preview of unsaved voice settings (POST, admin token). */
export async function previewSarvam(token: string, body: { text: string; lang: string; speaker: string; model: string; pace: number }) {
  const buf = await fetchBuffer('/api/announce', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  await playBuffer(buf)
}
