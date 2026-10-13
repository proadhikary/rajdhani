import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { LogOut, Monitor } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'
import { useAuth } from '../lib/auth'
import { ROLE_LABEL } from '../lib/types'
import type { ConnState } from '../lib/hooks'
import { ConnBadge } from './ConnBadge'
import { Logo } from './Logo'

export function StaffShell({ title, conn, children, actions }: {
  title: string
  conn?: ConnState
  children: ReactNode
  actions?: ReactNode
}) {
  const { profile, signOut } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const tab = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-sm font-semibold transition ${isActive ? 'bg-brand text-white' : 'text-muted hover:bg-surface-2 hover:text-ink'}`

  return (
    <div className="app-bg flex min-h-full flex-col">
      {/* The brand bar stays dark in both themes so the logo reads well. */}
      <header data-theme="dark" className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-3">
            <Logo className="h-8 w-auto sm:h-9" />
          </Link>
          <span className="hidden h-6 w-px bg-line sm:block" />
          <h1 className="text-base font-bold tracking-tight sm:text-lg">{title}</h1>
          {isAdmin && (
            <nav className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
              <NavLink to="/admin" end className={tab}>Admin</NavLink>
              <NavLink to="/cashier" className={tab}>Cashier</NavLink>
              <NavLink to="/handler" className={tab}>Handler</NavLink>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {conn && <ConnBadge conn={conn} />}
            <ThemeToggle />
            <a href="/status" target="_blank" rel="noreferrer" className="hidden rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink sm:block" title="Open TV display">
              <Monitor size={18} />
            </a>
            <div className="hidden text-right leading-tight md:block">
              <div className="text-sm font-semibold">{profile?.name}</div>
              <div className="text-[11px] text-muted">{profile ? ROLE_LABEL[profile.role] : ''}</div>
            </div>
            <button onClick={signOut} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink" title="Log out" aria-label="Log out">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-3 sm:px-4 sm:py-4">{children}</main>
    </div>
  )
}

export function Panel({ title, count, tone, children, className = '', hint }: {
  title: string
  count?: number
  tone: 'ready' | 'prep' | 'queue' | 'brand'
  children: ReactNode
  className?: string
  hint?: string
}) {
  const color = { ready: 'bg-ready', prep: 'bg-prep', queue: 'bg-queue', brand: 'bg-brand-2' }[tone]
  return (
    <section className={`card flex flex-col p-3 sm:p-4 ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        <h2 className="text-sm font-bold uppercase tracking-wider">{title}</h2>
        {count !== undefined && (
          <span className="num rounded-md bg-surface-2 px-2 text-lg font-bold leading-6 text-muted">{count}</span>
        )}
        {hint && <span className="ml-auto truncate text-xs text-muted">{hint}</span>}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 items-center justify-center py-6 text-center text-sm text-muted/70">{children}</div>
}
