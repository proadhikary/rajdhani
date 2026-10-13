import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'

export type Theme = 'light' | 'dark'

const KEY = 'rajdhani.theme'            // staff screens
const LOGIN_KEY = 'rajdhani.theme.login' // login / setup (separate so staff choice doesn't leak)
/** Always dark: the TV and customer-facing pages. */
export const DARK_ONLY = ['/status', '/tv', '/track', '/qr']
/** Dark unless the user picked light: login / first-run screens. */
export const DARK_DEFAULT = ['/', '/login', '/setup']

const matches = (list: string[], path: string) => list.some((p) => path === p || (p !== '/' && path.startsWith(p + '/')))

const listeners = new Set<() => void>()

function read(key: string): Theme | null {
  try {
    const v = localStorage.getItem(key)
    return v === 'dark' || v === 'light' ? v : null
  } catch {
    return null
  }
}

const prefs: Record<string, Theme | null> = { [KEY]: read(KEY), [LOGIN_KEY]: read(LOGIN_KEY) }
let snapshot = { ...prefs }

function setPref(key: string, t: Theme) {
  prefs[key] = t
  snapshot = { ...prefs }
  try { localStorage.setItem(key, t) } catch { /* ignore */ }
  listeners.forEach((l) => l())
}

const usePrefs = () =>
  useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb) },
    () => snapshot,
  )

const keyFor = (pathname: string) => (matches(DARK_DEFAULT, pathname) ? LOGIN_KEY : KEY)

/** Theme for a route: TV/customer pages always dark; login dark by default; staff light by default. */
export function themeFor(pathname: string, saved: Record<string, Theme | null>): Theme {
  if (matches(DARK_ONLY, pathname)) return 'dark'
  const key = keyFor(pathname)
  return saved[key] ?? (key === LOGIN_KEY ? 'dark' : 'light')
}

/** Current theme on this screen + a toggle that saves the opposite. */
export function useThemePref() {
  const pathname = useLocation().pathname
  const theme = themeFor(pathname, usePrefs())
  return { theme, toggle: () => setPref(keyFor(pathname), theme === 'light' ? 'dark' : 'light') }
}

/** Apply the right theme to <html> for the current route. */
export function useApplyTheme(pathname: string) {
  const effective = themeFor(pathname, usePrefs())
  useEffect(() => {
    document.documentElement.dataset.theme = effective
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', effective === 'light' ? '#f5f2ee' : '#120a07')
  }, [effective])
}
