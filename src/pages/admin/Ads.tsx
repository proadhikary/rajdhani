import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, CalendarClock, Eye, EyeOff, Maximize, Plus, Trash2, Upload } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAds, useNow } from '../../lib/hooks'
import type { Ad } from '../../lib/types'
import { adState } from '../../lib/takeover'
import { youtubeId, youtubeThumb } from '../../lib/youtube'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'

type Schedule = Pick<Ad, 'starts_at' | 'ends_at' | 'fullscreen_every_min' | 'in_rotation'>
const NO_SCHEDULE: Schedule = { starts_at: null, ends_at: null, fullscreen_every_min: 0, in_rotation: true }
const EVERY = [5, 10, 15, 20, 30, 45, 60, 120, 180]
const fmtEvery = (m: number) => (m < 60 || m % 60 ? `${m} min` : m === 60 ? 'hour' : `${m / 60} hours`)
const fmtWhen = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** ISO → value for <input type="datetime-local"> in this device's time zone. */
const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const checkSchedule = (s: Schedule) => {
  if (s.starts_at && s.ends_at && Date.parse(s.ends_at) <= Date.parse(s.starts_at)) return 'The end time must be after the start time'
  if (!s.in_rotation && !s.fullscreen_every_min) return 'Choose how often it goes full screen, or keep it in the small ad area'
  return null
}

export default function Ads() {
  const ads = useAds(true)
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Ad | null>(null)
  const now = useNow(5000)

  const patch = async (ad: Ad, p: Partial<Ad>) => {
    const { error } = await supabase.from('promos').update(p).eq('id', ad.id)
    if (error) toast({ tone: 'error', text: error.message })
    return !error
  }
  const showNow = async (ad: Ad) => {
    if (await patch(ad, { fullscreen_at: new Date().toISOString() })) toast({ tone: 'ok', text: `Showing full screen on the TV for ${ad.duration_s} seconds` })
  }
  const swap = async (i: number, j: number) => {
    if (j < 0 || j >= ads.length) return
    const list = ads.map((a, k) => ({ id: a.id, sort: k }))
    ;[list[i].sort, list[j].sort] = [list[j].sort, list[i].sort]
    await Promise.all(list.map((x) => supabase.from('promos').update({ sort: x.sort }).eq('id', x.id)))
  }
  const remove = async (ad: Ad) => {
    const { error } = await supabase.from('promos').delete().eq('id', ad.id)
    if (error) return toast({ tone: 'error', text: error.message })
    const path = ad.media_url?.split('/storage/v1/object/public/promos/')[1]
    if (path) await supabase.storage.from('promos').remove([decodeURIComponent(path)])
    toast({ tone: 'info', text: 'Ad removed' })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Shown in rotation at the bottom of the TV screen. Ads can also cover the full screen for offers and festival wishes; order calls always appear on top. Landscape images (16:5 or 16:9) look best.</p>
        <button className="btn-primary shrink-0" onClick={() => setAdding(true)}><Plus size={18} /> Add ad</button>
      </div>

      {!ads.length && <div className="card p-10 text-center text-muted">No ads yet — the TV shows the Rajdhani logo slide.</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ads.map((ad, i) => (
          <div key={ad.id} className={`card overflow-hidden ${['hidden', 'ended'].includes(adState(ad, now)) ? 'opacity-50' : ''}`}>
            <div className="flex aspect-[16/6] items-center justify-center bg-black">
              {ad.kind === 'image' && ad.media_url && <img src={ad.media_url} alt="" className="h-full w-full object-cover" />}
              {ad.kind === 'video' && ad.media_url && (youtubeId(ad.media_url) ? (
                <div className="relative h-full w-full">
                  <img src={youtubeThumb(youtubeId(ad.media_url)!)} alt="" className="h-full w-full object-cover" />
                  <span className="absolute left-2 top-2 rounded bg-[#ff0000] px-1.5 py-0.5 text-[10px] font-bold text-white">YouTube</span>
                </div>
              ) : (
                <video src={ad.media_url} className="h-full w-full object-cover" muted autoPlay loop playsInline />
              ))}
              {ad.kind === 'text' && <div className="bg-gradient-to-br from-brand to-red-900 px-4 text-center font-display text-2xl font-extrabold uppercase text-[#ffcc1a] h-full w-full flex items-center justify-center">{ad.title}</div>}
            </div>
            <div className="space-y-2 p-3">
              <div className="truncate font-semibold">{ad.title || <span className="text-muted">Untitled {ad.kind}</span>}</div>
              <ScheduleSummary ad={ad} now={now} />
              <div className="flex items-center gap-1">
                <label className="flex items-center gap-1 text-xs text-muted">
                  <input type="number" min={3} max={300} defaultValue={ad.duration_s} className="field w-16 px-2 py-1 text-sm" onBlur={(e) => Number(e.target.value) !== ad.duration_s && patch(ad, { duration_s: Math.min(300, Math.max(3, Number(e.target.value) || 10)) })} />
                  sec
                </label>
                <div className="ml-auto flex flex-wrap justify-end gap-1">
                  <button className="btn-ghost px-2 py-1.5" onClick={() => showNow(ad)} disabled={adState(ad, now) !== 'live'} title="Show full screen now"><Maximize size={15} /></button>
                  <button className="btn-ghost px-2 py-1.5" onClick={() => setEditing(ad)} title="Schedule and full screen"><CalendarClock size={15} /></button>
                  <button className="btn-ghost px-2 py-1.5" onClick={() => swap(i, i - 1)} disabled={i === 0} title="Move earlier"><ArrowUp size={15} /></button>
                  <button className="btn-ghost px-2 py-1.5" onClick={() => swap(i, i + 1)} disabled={i === ads.length - 1} title="Move later"><ArrowDown size={15} /></button>
                  <button className="btn-ghost px-2 py-1.5" onClick={() => patch(ad, { active: !ad.active })} title={ad.active ? 'Hide' : 'Show'}>{ad.active ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                  <button className="btn-danger px-2 py-1.5" onClick={() => remove(ad)} title="Delete"><Trash2 size={15} /></button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && <EditSchedule key={editing.id} ad={editing} onClose={() => setEditing(null)} onSave={(s) => patch(editing, s)} />}
      <AddAd open={adding} onClose={() => setAdding(false)} nextSort={ads.length} />
    </div>
  )
}

function ScheduleSummary({ ad, now }: { ad: Ad; now: number }) {
  const state = adState(ad, now)
  const parts = [
    state === 'hidden' ? 'Hidden'
      : state === 'ended' ? `Ended ${fmtWhen(ad.ends_at!)}`
      : state === 'scheduled' ? `Starts ${fmtWhen(ad.starts_at!)}`
      : ad.ends_at ? `Live until ${fmtWhen(ad.ends_at)}` : 'Live',
    ad.fullscreen_every_min ? `Full screen every ${fmtEvery(ad.fullscreen_every_min)}` : '',
    ad.in_rotation === false ? 'Not in small ad area' : '',
  ]
  return <div className={`text-xs ${state === 'live' ? 'text-ready' : 'text-muted'}`}>{parts.filter(Boolean).join(' · ')}</div>
}

function ScheduleFields({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const set = (p: Partial<Schedule>) => onChange({ ...value, ...p })
  const time = (k: 'starts_at' | 'ends_at', label: string) => (
    <label className="block text-sm text-muted">
      {label}
      <input type="datetime-local" className="field mt-1 px-3 py-2 text-sm" value={toLocal(value[k])} onChange={(e) => set({ [k]: e.target.value ? new Date(e.target.value).toISOString() : null })} />
    </label>
  )
  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="space-y-3">
        {time('starts_at', 'Start (optional)')}
        {time('ends_at', 'End (optional)')}
      </div>
      <label className="block text-sm text-muted">
        Cover the full screen
        <select className="field mt-1 py-2" value={value.fullscreen_every_min} onChange={(e) => { const n = Number(e.target.value); set({ fullscreen_every_min: n, ...(n ? {} : { in_rotation: true }) }) }}>
          <option value={0}>Never</option>
          {EVERY.map((m) => <option key={m} value={m}>Every {fmtEvery(m)}</option>)}
        </select>
      </label>
      {value.fullscreen_every_min > 0 && (
        <>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={value.in_rotation} onChange={(e) => set({ in_rotation: e.target.checked })} />
            Also show in the small ad area
          </label>
          <p className="text-xs text-muted">{value.starts_at ? 'First appears exactly at the start time, then repeats.' : 'Follows the clock, e.g. every 30 min = on the hour and half hour.'}</p>
        </>
      )}
    </div>
  )
}

function EditSchedule({ ad, onClose, onSave }: { ad: Ad; onClose: () => void; onSave: (s: Schedule) => Promise<boolean> }) {
  const toast = useToast()
  const [s, setS] = useState<Schedule>({
    starts_at: ad.starts_at ?? null,
    ends_at: ad.ends_at ?? null,
    fullscreen_every_min: ad.fullscreen_every_min ?? 0,
    in_rotation: ad.in_rotation ?? true,
  })
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = checkSchedule(s)
    if (problem) return toast({ tone: 'error', text: problem })
    setBusy(true)
    const ok = await onSave(s)
    setBusy(false)
    if (!ok) return
    toast({ tone: 'ok', text: 'Schedule saved' })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={`Schedule: ${ad.title || `untitled ${ad.kind}`}`}>
      <form onSubmit={submit} className="space-y-3">
        <ScheduleFields value={s} onChange={setS} />
        <button className="btn-primary h-12 w-full" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </Modal>
  )
}

function AddAd({ open, onClose, nextSort }: { open: boolean; onClose: () => void; nextSort: number }) {
  const toast = useToast()
  const [kind, setKind] = useState<Ad['kind']>('image')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [duration, setDuration] = useState(10)
  const [schedule, setSchedule] = useState<Schedule>(NO_SCHEDULE)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const problem = checkSchedule(schedule)
      if (problem) throw new Error(problem)
      let media_url: string | null = url || null
      if (kind !== 'text' && file) {
        if (file.size > 50 * 1024 * 1024) throw new Error('File is larger than 50 MB')
        const path = `${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`
        const { error } = await supabase.storage.from('promos').upload(path, file, { contentType: file.type, upsert: false })
        if (error) throw error
        media_url = supabase.storage.from('promos').getPublicUrl(path).data.publicUrl
      }
      if (kind !== 'text' && !media_url) throw new Error('Choose a file or paste a URL')
      if (media_url && !file && /youtu\.?be/.test(media_url)) {
        const id = youtubeId(media_url)
        if (!id) throw new Error('That YouTube link is not recognised. Use the video’s share link.')
        if (kind !== 'video') throw new Error('YouTube links must be added as a Video ad')
        const ok = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
          .then((r) => r.status !== 401 && r.status !== 403)
          .catch(() => true) // can't check (offline / CORS) → allow
        if (!ok) throw new Error('The owner of this YouTube video does not allow it to be embedded. Pick another video or upload the file.')
      }
      if (kind === 'text' && !title) throw new Error('Text ads need a headline')
      const { error } = await supabase.from('promos').insert({ kind, title, body, media_url: kind === 'text' ? null : media_url, duration_s: duration, sort: nextSort, ...schedule })
      if (error) throw error
      toast({ tone: 'ok', text: schedule.starts_at && Date.parse(schedule.starts_at) > Date.now() ? `Ad added — starts ${fmtWhen(schedule.starts_at)}` : 'Ad added — it is live on the TV' })
      setTitle(''); setBody(''); setFile(null); setUrl(''); setSchedule(NO_SCHEDULE)
      onClose()
    } catch (err) {
      toast({ tone: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add advertisement">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {(['image', 'video', 'text'] as const).map((k) => (
            <button type="button" key={k} onClick={() => { setKind(k); setDuration(k === 'video' ? 30 : 10) }} className={`rounded-xl border py-2 text-sm font-semibold capitalize ${kind === k ? 'border-brand-2 bg-brand-2/15 text-brand-2' : 'border-line text-muted'}`}>{k}</button>
          ))}
        </div>
        <input className="field" placeholder={kind === 'text' ? 'Headline, e.g. Combo Meal ₹149' : 'Caption (optional)'} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="field" placeholder="Sub-text (optional)" value={body} onChange={(e) => setBody(e.target.value)} />
        {kind !== 'text' && (
          <>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line px-4 py-4 text-sm text-muted hover:border-brand-2">
              <Upload size={18} />
              <span className="truncate">{file ? file.name : `Upload ${kind} file`}</span>
              <input type="file" className="hidden" accept={kind === 'image' ? 'image/*' : 'video/*'} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <input className="field" placeholder={kind === 'video' ? '…or paste a YouTube link / .mp4 URL' : '…or paste a public image URL'} value={url} onChange={(e) => setUrl(e.target.value)} disabled={!!file} />
            {kind === 'video' && <p className="text-xs text-muted">Videos play muted. The TV speaker is kept free for order announcements.</p>}
          </>
        )}
        <label className="flex items-center gap-3 text-sm text-muted">
          Show for
          <input type="number" min={3} max={300} className="field w-20 py-2" value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          seconds{kind === 'video' && ' max (moves on earlier if the video ends)'}
        </label>
        <ScheduleFields value={schedule} onChange={setSchedule} />
        <button className="btn-primary h-12 w-full" disabled={busy}>{busy ? 'Uploading…' : 'Add to TV'}</button>
      </form>
    </Modal>
  )
}
