import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { loading, session, profile } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenSpinner />
  if (!session || !profile) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (profile.role !== 'admin' && !roles.includes(profile.role)) return <Navigate to="/" replace />
  return <>{children}</>
}

export function FullScreenSpinner() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand-2" />
    </div>
  )
}
