import { Moon, Sun } from 'lucide-react'
import { useThemePref } from '../lib/theme'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useThemePref()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <button onClick={toggle} className={`rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink ${className}`} title={`Switch to ${next} mode`} aria-label={`Switch to ${next} mode`}>
      {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  )
}
