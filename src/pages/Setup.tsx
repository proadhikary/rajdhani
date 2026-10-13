import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { staffApi } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { Logo } from '../components/Logo'
import { ThemeToggle } from '../components/ThemeToggle'

/** One-time page to create the first admin account. Refuses once an admin exists. */
export default function Setup() {
  const { signIn } = useAuth()
  const [form, setForm] = useState({ name: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await staffApi({ action: 'bootstrap', ...form })
      await signIn(form.phone, form.password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-bg relative flex min-h-full items-center justify-center p-4">
      <ThemeToggle className="absolute right-3 top-3" />
      <div className="w-full max-w-sm">
        <div data-theme="dark" className="mb-4 rounded-2xl bg-bg px-6 py-5 shadow-lg">
          <Logo className="mx-auto w-56" />
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <h1 className="text-xl font-bold">First-time setup</h1>
            <p className="text-sm text-muted">Create the owner / admin account. This only works once.</p>
          </div>
          <input className="field" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input className="field" type="tel" inputMode="numeric" placeholder="10-digit phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <input className="field" type="password" placeholder="Password (min 6 characters)" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          {error && <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger-ink">{error}</div>}
          <button className="btn-primary h-12 w-full" disabled={busy}>{busy ? 'Creating…' : 'Create admin & sign in'}</button>
        </form>
        <p className="mt-4 text-center text-sm text-muted"><Link to="/login" className="underline">Back to login</Link></p>
      </div>
    </div>
  )
}
