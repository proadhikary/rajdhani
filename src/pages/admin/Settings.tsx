import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Volume2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useSettings } from '../../lib/hooks'
import { buildMessage, chime, LANG_CODE, previewSarvam, speak, unlockAudio, type VoiceLang } from '../../lib/announce'
import type { Settings } from '../../lib/types'
import { useToast } from '../../components/Toast'

const SARVAM_SPEAKERS = ['ritu_hi_ads_informal', 'shubh_enhi_ads', 'shubh_hi_devotional']
const fmtHour = (h: number) => (h === 0 ? '12:00 midnight' : h === 12 ? '12:00 noon' : `${h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`)
const MSG_HINT = '{n} = the order number · {digits} = digit by digit (one zero three)'

export default function SettingsTab() {
  const live = useSettings()
  const toast = useToast()
  const [s, setS] = useState<Settings>(live)
  const [busy, setBusy] = useState(false)
  useEffect(() => setS(live), [live.updated_at])

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { id: _id, updated_at: _u, day_started_at: _d, ...rest } = s
    const { error } = await supabase.from('settings').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', 1)
    setBusy(false)
    toast(error ? { tone: 'error', text: error.message } : { tone: 'ok', text: 'Settings saved — screens update instantly' })
  }

  const [testing, setTesting] = useState(false)
  const test = async () => {
    unlockAudio()
    setTesting(true)
    try {
      await chime('ready')
      const { data } = await supabase.auth.getSession()
      const langs: VoiceLang[] = s.announce_hindi ? ['en', 'hi'] : ['en']
      for (const [i, lang] of langs.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, 600))
        const code = LANG_CODE[lang]
        const text = buildMessage(lang === 'hi' ? s.announce_template_hi : s.announce_template, 103, code)
        if (s.voice_engine === 'sarvam') {
          await previewSarvam(data.session?.access_token ?? '', {
            text,
            lang: code,
            speaker: lang === 'hi' ? s.sarvam_speaker_hi : s.sarvam_speaker_en,
            model: s.sarvam_model,
            pace: s.sarvam_pace,
          })
        } else {
          await speak(text, code)
        }
      }
    } catch (e) {
      toast({ tone: 'error', text: (e as Error).message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4 lg:grid-cols-2">
      <Section title="Branding & TV">
        <Field label="Store name"><input className="field" value={s.store_name} onChange={(e) => set('store_name', e.target.value)} /></Field>
        <Field label="Tagline"><input className="field" value={s.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
        <Field label="Scrolling ticker message"><textarea className="field min-h-20" value={s.ticker} onChange={(e) => set('ticker', e.target.value)} /></Field>
        <Field label="Hide ready orders from TV after (minutes)" hint="0 = keep until marked served">
          <input type="number" min={0} max={240} className="field" value={s.ready_display_minutes} onChange={(e) => set('ready_display_minutes', Number(e.target.value))} />
        </Field>
        <Field label="Cashier quick buttons (+1, +2 …)">
          <input type="number" min={2} max={12} className="field" value={s.quick_buttons} onChange={(e) => set('quick_buttons', Number(e.target.value))} />
        </Field>
        <Field label="New day starts at" hint="Order numbers start again from 1. Orders still open from the day before are closed automatically. To reset at any other time, use Overview → Start new day.">
          <select className="field" value={s.day_reset_hour} onChange={(e) => set('day_reset_hour', Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Voice announcements">
        <label className="flex items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={s.announce_enabled} onChange={(e) => set('announce_enabled', e.target.checked)} />
          <span className="font-medium">Announce ready orders on the TV</span>
        </label>
        <Field label="1st · English message (Indian English voice)" hint={MSG_HINT}>
          <textarea className="field min-h-20" value={s.announce_template} onChange={(e) => set('announce_template', e.target.value)} />
        </Field>
        <label className="flex items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={s.announce_hindi} onChange={(e) => set('announce_hindi', e.target.checked)} />
          <span className="font-medium">Then repeat in Hindi</span>
        </label>
        {s.announce_hindi && (
          <Field label="2nd · Hindi message" hint={MSG_HINT}>
            <textarea className="field min-h-20" value={s.announce_template_hi} onChange={(e) => set('announce_template_hi', e.target.value)} />
          </Field>
        )}
        <Field label="Voice">
          <div className="grid grid-cols-2 gap-2">
            {([['sarvam', 'Sarvam AI (natural)'], ['browser', 'Browser voice (free)']] as const).map(([k, label]) => (
              <button type="button" key={k} onClick={() => set('voice_engine', k)} className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${s.voice_engine === k ? 'border-brand-2 bg-brand-2/15 text-brand-2' : 'border-line text-muted'}`}>{label}</button>
            ))}
          </div>
        </Field>
        {s.voice_engine === 'sarvam' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="English speaker">
              <input className="field" list="sarvam-speakers" value={s.sarvam_speaker_en} onChange={(e) => set('sarvam_speaker_en', e.target.value.trim())} />
            </Field>
            <Field label="Hindi speaker">
              <input className="field" list="sarvam-speakers" value={s.sarvam_speaker_hi} onChange={(e) => set('sarvam_speaker_hi', e.target.value.trim())} />
            </Field>
            <datalist id="sarvam-speakers">{SARVAM_SPEAKERS.map((v) => <option key={v} value={v} />)}</datalist>
            <Field label="Model">
              <select className="field" value={s.sarvam_model} onChange={(e) => set('sarvam_model', e.target.value)}>
                {['bulbul:v4-flash', 'bulbul:v3', 'bulbul:v2'].map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label={`Pace · ${Number(s.sarvam_pace).toFixed(2)}×`}>
              <input type="range" min={0.5} max={2} step={0.05} className="mt-3 w-full accent-[var(--color-brand-2)]" value={s.sarvam_pace} onChange={(e) => set('sarvam_pace', Number(e.target.value))} />
            </Field>
          </div>
        )}
        <Field label="Play the whole announcement">
          <select className="field" value={s.announce_repeat} onChange={(e) => set('announce_repeat', Number(e.target.value))}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n === 1 ? 'Once' : `${n} times`}</option>)}
          </select>
        </Field>
        <button type="button" className="btn-ghost w-full" onClick={test} disabled={testing}><Volume2 size={18} /> {testing ? 'Playing…' : 'Test with order #103'}</button>
        <p className="text-xs text-muted">{s.voice_engine === 'sarvam' ? 'English is spoken with en-IN, Hindi with hi-IN, so numbers are read in the matching language. Each clip is generated once per number and cached. If Sarvam is unreachable, the TV uses the browser voice.' : 'Uses the voices installed on the TV’s browser. Quality varies by device.'}</p>
      </Section>

      <div className="lg:col-span-2">
        <button className="btn-primary h-12 w-full sm:w-auto sm:px-10" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
      </div>
    </form>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card space-y-4 p-5">
      <h3 className="font-bold">{title}</h3>
      {children}
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted/70">{hint}</span>}
    </label>
  )
}
