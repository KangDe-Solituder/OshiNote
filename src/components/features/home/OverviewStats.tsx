import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../../i18n/useI18n'

interface Stat {
  icon: LucideIcon
  label: string
  value?: number
  to: string
}

export function OverviewStats({ items }: { items: Stat[] }) {
  const { locale } = useI18n()
  return (
    <div className="overview-stats-grid rounded-2xl border border-border-color bg-bg-card p-1.5 shadow-e1">
      {items.map(({ icon: Icon, label, value, to }) => (
        <Link key={to} to={to} className="group flex min-w-0 items-center gap-3 rounded-xl px-[clamp(8px,1.6cqw,24px)] py-2 transition-colors hover:bg-bg-secondary/70">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
            <Icon size={18} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xl font-semibold leading-tight tabular-nums">{value?.toLocaleString(locale) ?? '—'}</span>
            <span className="block truncate text-xs text-text-secondary">{label}</span>
          </span>
          <ChevronRight size={15} className="ml-auto shrink-0 text-text-muted transition-colors group-hover:text-accent" />
        </Link>
      ))}
    </div>
  )
}
