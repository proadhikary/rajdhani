import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Eye, EyeOff, Phone, Lock } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { ROLE_HOME } from '../lib/types'
import { Logo } from '../components/Logo'
import { ThemeToggle } from '../components/ThemeToggle'
import { FullScreenSpinner } from '../components/RequireRole'

export default function Login() {
  const { session, profile, loading, error: authError, signIn, signOut } = useAuth()
  const location = useLocation()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading && session) return <FullScreenSpinner />
  if (session && profile) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : ROLE_HOME[profile.role]} replace />
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await signIn(phone, password)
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
        <div data-theme="dark" className="mb-4 rounded-2xl bg-bg px-6 py-6 shadow-lg">
          <Logo className="mx-auto w-64 max-w-full drop-shadow-[0_8px_30px_rgba(227,38,47,0.35)]" />
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6 shadow-2xl">
          <div>
            <h1 className="text-xl font-bold">Staff login</h1>
            <p className="text-sm text-muted">Cashier, food handler or admin</p>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">Phone number</span>
            <div className="relative">
              <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="field pl-11"
                type="tel"
                inputMode="numeric"
                autoComplete="username"
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ''))}
                required
              />
            </div>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">Password</span>
            <div className="relative">
              <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="field px-11"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {(error || (session && authError)) && (
            <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger-ink">
              {error ?? authError}
              {session && authError && <button type="button" className="ml-2 underline" onClick={signOut}>Sign out</button>}
            </div>
          )}
          <button className="btn-primary h-12 w-full text-base" disabled={busy}>
            {busy ? 'Signing in…' : 'Login'}
          </button>
        </form>
        <div className="mt-6 flex justify-center gap-6 text-sm text-muted">
          <Link to="/status" className="hover:text-ink">TV display</Link>
          <Link to="/track" className="hover:text-ink">Track an order</Link>
          <Link to="/setup" className="hover:text-ink">First-time setup</Link>
        </div>
      </div>
    </div>
  )
}
