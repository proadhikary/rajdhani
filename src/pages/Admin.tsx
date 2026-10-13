import { useSearchParams } from 'react-router'
import { BarChart3, History, Image, Settings as Cog, Users } from 'lucide-react'
import { StaffShell } from '../components/StaffShell'
import Overview from './admin/Overview'
import HistoryTab from './admin/History'
import Staff from './admin/Staff'
import Ads from './admin/Ads'
import SettingsTab from './admin/Settings'

const TABS = [
  { key: 'overview', label: 'Overview', icon: BarChart3, el: Overview },
  { key: 'history', label: 'Orders', icon: History, el: HistoryTab },
  { key: 'staff', label: 'Staff', icon: Users, el: Staff },
  { key: 'ads', label: 'TV Ads', icon: Image, el: Ads },
  { key: 'settings', label: 'Settings', icon: Cog, el: SettingsTab },
] as const

export default function Admin() {
  const [params, setParams] = useSearchParams()
  const active = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const El = active.el
  return (
    <StaffShell title="Admin">
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key })}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${active.key === t.key ? 'bg-surface-2 text-ink shadow' : 'text-muted hover:text-ink'}`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>
      <El />
    </StaffShell>
  )
}
