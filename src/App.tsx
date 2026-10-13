import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useApplyTheme } from './lib/theme'
import { useAuth } from './lib/auth'
import { ROLE_HOME } from './lib/types'
import { FullScreenSpinner, RequireRole } from './components/RequireRole'
const Login = lazy(() => import('./pages/Login'))
const Setup = lazy(() => import('./pages/Setup'))
const Cashier = lazy(() => import('./pages/Cashier'))
const Handler = lazy(() => import('./pages/Handler'))
const TV = lazy(() => import('./pages/TV'))
const Track = lazy(() => import('./pages/Track'))
const Admin = lazy(() => import('./pages/Admin'))
const QRPoster = lazy(() => import('./pages/QRPoster'))

function Home() {
  const { loading, session, profile } = useAuth()
  if (loading && session) return <FullScreenSpinner />
  return <Navigate to={profile ? ROLE_HOME[profile.role] : '/login'} replace />
}

function HandlerRoute() {
  const { profile } = useAuth()
  return <Handler admin={profile?.role === 'admin'} />
}

export default function App() {
  useApplyTheme(useLocation().pathname)
  return (
    <Suspense fallback={<FullScreenSpinner />}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/status" element={<TV />} />
      <Route path="/tv" element={<Navigate to="/status" replace />} />
      <Route path="/track" element={<Track />} />
      <Route path="/qr" element={<QRPoster />} />
      <Route path="/cashier" element={<RequireRole roles={['cashier']}><Cashier /></RequireRole>} />
      <Route path="/handler" element={<RequireRole roles={['handler']}><HandlerRoute /></RequireRole>} />
      <Route path="/admin" element={<RequireRole roles={['admin']}><Admin /></RequireRole>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}
