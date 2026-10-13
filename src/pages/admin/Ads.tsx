import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2, Upload } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAds } from '../../lib/hooks'
import type { Ad } from '../../lib/types'
import { youtubeId, youtubeThumb } from '../../lib/youtube'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'

export default function Ads() {
  const ads = useAds(true)
  const toast = useToast()
  const [adding, setAdding] = useState(false)

  const patch = async (ad: Ad, p: Partial<Ad>) => {
    const { error } = await supabase.from('ads').update(p).eq('id', ad.id)
    if (error) toast({ tone: 'error', text: error.message })
  }
  const swap = async (i: number, j: number) => {
    if (j < 0 || j >= ads.length) return
    const list = ads.map((a, k) => ({ id: a.id, sort: k }))
    ;[list[i].sort, list[j].sort] = [list[j].sort, list[i].sort]
    await Promise.all(list.map((x) => supabase.from('ads').update({ sort: x.sort }).eq('id', x.id)))
  }
  const remove = async (ad: Ad) => {
    const { error } = await supabase.from('ads').delete().eq('id', ad.id)
    if (error) return toast({ tone: 'error', text: error.message })
    const path = ad.media_url?.split('/storage/v1/object/public/ads/')[1]
    if (path) await supabase.storage.from('ads').remove([decodeURIComponent(path)])
    toast({ tone: 'info', text: 'Ad removed' })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Shown in rotation at the bottom of the TV screen. Landscape images (16:5 or 16:9) look best.</p>
        <button className="btn-primary shrink-0" onClick={() => setAdding(true)}><Plus size={18} /> Add ad</button>
      </div>

      {!ads.length && <div className="card p-10 text-center text-muted">No ads yet — the TV shows the Rajdhani logo slide.</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ads.map((ad, i) => (
          <div key={ad.id} className={`card overflow-hidden ${ad.active ? '' : 'opacity-50'}`}>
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
              <div className="flex items-center gap-1">
                <label className="flex items-center gap-1 text-xs text-muted">
                  <input type="number" min={3} max={300} defaultValue={ad.duration_s} className="field w-16 px-2 py-1 text-sm" onBlur={(e) => Number(e.target.value) !== ad.duration_s && patch(ad, { duration_s: Math.min(300, Math.max(3, Number(e.target.value) || 10)) })} />
                  sec
                </label>
                <div className="ml-auto flex gap-1">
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

      <AddAd open={adding} onClose={() => setAdding(false)} nextSort={ads.length} />
    </div>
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
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      let media_url: string | null = url || null
      if (kind !== 'text' && file) {
        if (file.size > 50 * 1024 * 1024) throw new Error('File is larger than 50 MB')
        const path = `${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`
        const { error } = await supabase.storage.from('ads').upload(path, file, { contentType: file.type, upsert: false })
        if (error) throw error
        media_url = supabase.storage.from('ads').getPublicUrl(path).data.publicUrl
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
      const { error } = await supabase.from('ads').insert({ kind, title, body, media_url: kind === 'text' ? null : media_url, duration_s: duration, sort: nextSort })
      if (error) throw error
      toast({ tone: 'ok', text: 'Ad added — it is live on the TV' })
      setTitle(''); setBody(''); setFile(null); setUrl('')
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
        <button className="btn-primary h-12 w-full" disabled={busy}>{busy ? 'Uploading…' : 'Add to TV'}</button>
      </form>
    </Modal>
  )
}
