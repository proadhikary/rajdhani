import { createClient } from '@supabase/supabase-js'
import type { Config } from '@netlify/functions'

/**
 * Sarvam AI text-to-speech for TV announcements. The API key stays server-side.
 *
 *   GET  /api/announce?n=103&lang=en|hi&v=<settings.updated_at>
 *        en → English message spoken in Indian English (en-IN)
 *        hi → Hindi message spoken in Hindi (hi-IN)
 *        Public (the TV is not signed in). The text is always built from the
 *        saved template, so callers can't make it say anything else. `v` must
 *        match the current settings version, so the CDN cache can't be bypassed.
 *        Responses are cached at the edge, so each number costs one Sarvam call
 *        per settings version.
 *
 *   POST /api/announce  { text, lang, speaker, model, pace }   (admins only)
 *        Preview unsaved voice settings from the admin panel.
 */

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
const sarvamKey = process.env.SARVAM_API_KEY

const DEFAULTS = {
  announce_template: 'Order number {n}, your order is ready. Please collect from the counter.',
  announce_template_hi: 'ऑर्डर नंबर {n}, आपका ऑर्डर तैयार है। कृपया काउंटर से ले लें।',
  sarvam_speaker_en: 'ritu_hi_ads_informal',
  sarvam_speaker_hi: 'ritu_hi_ads_informal',
  sarvam_model: 'bulbul:v4-flash',
  sarvam_pace: 1,
}

const LANG_CODE = { en: 'en-IN', hi: 'hi-IN' } as const

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const HI_DIGITS = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ']
const buildMessage = (template: string, n: number, lang: string) => {
  const digits = String(n).split('').map((d) => (lang.startsWith('hi') ? HI_DIGITS[+d] : d)).join(' ')
  return template.replaceAll('{n}', String(n)).replaceAll('{digits}', digits)
}

interface Voice { text: string; lang: string; speaker: string; model: string; pace: number }

async function synthesize(v: Voice): Promise<Uint8Array> {
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'api-subscription-key': sarvamKey! },
    body: JSON.stringify({
      text: v.text.slice(0, 2500),
      target_language_code: v.lang,
      speaker: v.speaker,
      model: v.model,
      pace: Math.min(2, Math.max(0.5, Number(v.pace) || 1)),
      speech_sample_rate: 24000,
      output_audio_codec: 'mp3',
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Sarvam ${res.status}: ${detail.slice(0, 300)}`)
  }
  const data = (await res.json()) as { audios?: string[] }
  if (!data.audios?.[0]) throw new Error('Sarvam returned no audio')
  return Uint8Array.from(Buffer.from(data.audios.join(''), 'base64'))
}

const audio = (bytes: Uint8Array, cacheable: boolean) =>
  new Response(bytes.buffer as ArrayBuffer, {
    headers: {
      'content-type': 'audio/mpeg',
      'cache-control': cacheable ? 'public, max-age=86400' : 'no-store',
      ...(cacheable ? { 'netlify-cdn-cache-control': 'public, max-age=31536000, durable' } : {}),
    },
  })

export default async (req: Request) => {
  if (!sarvamKey) return json({ error: 'Server is missing SARVAM_API_KEY' }, 500)
  if (!url || !secret) return json({ error: 'Server is missing SUPABASE_SECRET_KEY' }, 500)
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })

  try {
    if (req.method === 'GET') {
      const q = new URL(req.url).searchParams
      const n = Number(q.get('n'))
      if (!Number.isInteger(n) || n <= 0 || n >= 100000) return json({ error: 'Invalid order number' }, 400)
      const lang = q.get('lang') === 'hi' ? 'hi' : 'en'
      const { data: row } = await db.from('settings').select('*').eq('id', 1).maybeSingle()
      const s = { ...DEFAULTS, ...(row ?? {}) }
      if (q.get('v') !== (row?.updated_at ?? '')) return json({ error: 'Stale settings version' }, 409)
      const code = LANG_CODE[lang]
      const bytes = await synthesize({
        text: buildMessage(lang === 'hi' ? s.announce_template_hi : s.announce_template, n, code),
        lang: code,
        speaker: lang === 'hi' ? s.sarvam_speaker_hi : s.sarvam_speaker_en,
        model: s.sarvam_model,
        pace: s.sarvam_pace,
      })
      return audio(bytes, true)
    }

    if (req.method === 'POST') {
      const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
      if (!token) return json({ error: 'Not signed in' }, 401)
      const { data: u } = await db.auth.getUser(token)
      if (!u.user) return json({ error: 'Session expired' }, 401)
      const { data: me } = await db.from('profiles').select('role, active').eq('id', u.user.id).single()
      if (me?.role !== 'admin' || !me.active) return json({ error: 'Admins only' }, 403)
      const b = (await req.json()) as Partial<Voice>
      const bytes = await synthesize({
        text: String(b.text ?? '').trim() || 'नमस्ते',
        lang: b.lang === 'hi-IN' ? 'hi-IN' : 'en-IN',
        speaker: b.speaker || DEFAULTS.sarvam_speaker_en,
        model: b.model || DEFAULTS.sarvam_model,
        pace: Number(b.pace) || 1,
      })
      return audio(bytes, false)
    }

    return json({ error: 'Method not allowed' }, 405)
  } catch (e) {
    return json({ error: (e as Error).message }, 502)
  }
}

export const config: Config = { path: '/api/announce' }
