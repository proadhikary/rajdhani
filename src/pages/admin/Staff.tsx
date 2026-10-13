import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { KeyRound, Plus, Trash2, UserCheck, UserX } from 'lucide-react'
import { staffApi } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { ROLE_LABEL, type Profile, type Role } from '../../lib/types'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'

const ROLES: Role[] = ['cashier', 'handler', 'admin']

export default function Staff() {
  const { profile: me } = useAuth()
  const toast = useToast()
  const [staff, setStaff] = useState<Profile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [resetFor, setResetFor] = useState<Profile | null>(null)
  const [deleteFor, setDeleteFor] = useState<Profile | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await staffApi<{ staff: Profile[] }>({ action: 'list' })
      setStaff(r.staff)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const update = async (p: Profile, patch: Record<string, unknown>, msg: string) => {
    try {
      await staffApi({ action: 'update', id: p.id, ...patch })
      toast({ tone: 'ok', text: msg })
      load()
    } catch (e) {
      toast({ tone: 'error', text: (e as Error).message })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">Staff log in with their phone number and password.</p>
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={18} /> Add staff</button>
      </div>
      {error && <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger-ink">{error}</div>}

      <div className="grid gap-2">
        {staff.map((p) => (
          <div key={p.id} className={`card flex flex-wrap items-center gap-3 p-3 ${p.active ? '' : 'opacity-60'}`}>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand/20 text-lg font-bold text-brand-2">{p.name.slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{p.name} {p.id === me?.id && <span className="text-xs text-muted">(you)</span>} {!p.active && <span className="ml-1 rounded bg-danger/20 px-1.5 text-xs text-danger-ink">inactive</span>}</div>
              <div className="text-sm text-muted">{p.phone}</div>
            </div>
            <select
              className="field w-auto py-2"
              value={p.role}
              disabled={p.id === me?.id}
              onChange={(e) => update(p, { role: e.target.value }, `${p.name} is now ${ROLE_LABEL[e.target.value as Role]}`)}
            >
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
            <div className="flex gap-1">
              <button className="btn-ghost px-3" title="Reset password" onClick={() => setResetFor(p)}><KeyRound size={16} /></button>
              {p.id !== me?.id && (
                <>
                  <button className="btn-ghost px-3" title={p.active ? 'Deactivate' : 'Activate'} onClick={() => update(p, { active: !p.active }, p.active ? `${p.name} deactivated` : `${p.name} activated`)}>
                    {p.active ? <UserX size={16} /> : <UserCheck size={16} />}
                  </button>
                  <button className="btn-danger px-3" title="Delete" onClick={() => setDeleteFor(p)}><Trash2 size={16} /></button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <AddStaff open={adding} onClose={() => setAdding(false)} onDone={load} />

      <Modal open={!!resetFor} onClose={() => setResetFor(null)} title={`New password for ${resetFor?.name}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const pw = new FormData(e.currentTarget).get('pw') as string
            update(resetFor!, { password: pw }, 'Password updated')
            setResetFor(null)
          }}
          className="space-y-3"
        >
          <input name="pw" className="field" type="text" minLength={6} placeholder="New password (min 6)" required autoFocus />
          <button className="btn-primary w-full">Save password</button>
        </form>
      </Modal>

      <Modal open={!!deleteFor} onClose={() => setDeleteFor(null)} title="Delete staff member?">
        <p className="mb-4 text-sm text-muted">{deleteFor?.name} ({deleteFor?.phone}) will lose access permanently. Their past orders are kept.</p>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => setDeleteFor(null)}>Cancel</button>
          <button
            className="btn-primary flex-1"
            onClick={async () => {
              const p = deleteFor!
              setDeleteFor(null)
              try {
                await staffApi({ action: 'delete', id: p.id })
                toast({ tone: 'ok', text: `${p.name} deleted` })
                load()
              } catch (e) {
                toast({ tone: 'error', text: (e as Error).message })
              }
            }}
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  )
}

function AddStaff({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', phone: '', password: '', role: 'cashier' as Role })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await staffApi({ action: 'create', ...form })
      toast({ tone: 'ok', text: `${form.name} added as ${ROLE_LABEL[form.role]}` })
      setForm({ name: '', phone: '', password: '', role: 'cashier' })
      onDone()
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add staff member">
      <form onSubmit={submit} className="space-y-3">
        <input className="field" placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="field" type="tel" inputMode="numeric" placeholder="10-digit phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
        <input className="field" type="text" placeholder="Password (min 6)" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((r) => (
            <button type="button" key={r} onClick={() => setForm({ ...form, role: r })} className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition ${form.role === r ? 'border-brand-2 bg-brand-2/15 text-brand-2' : 'border-line text-muted'}`}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        {error && <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger-ink">{error}</div>}
        <button className="btn-primary h-12 w-full" disabled={busy}>{busy ? 'Adding…' : 'Add staff'}</button>
      </form>
    </Modal>
  )
}
