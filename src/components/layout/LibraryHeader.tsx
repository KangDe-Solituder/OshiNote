import type { ReactNode } from 'react'
import { Search } from 'lucide-react'
import { PAGE_PREVIEW_HEADER_CLASS, PAGE_WIDE_FRAME_CLASS } from './pageShell'

interface LibraryHeaderProps {
  title: string
  subtitle?: string
  query: string
  onQueryChange: (query: string) => void
  placeholder: string
  action: ReactNode
  children: ReactNode
}

export function LibraryHeader({ title, subtitle, query, onQueryChange, placeholder, action, children }: LibraryHeaderProps) {
  return (
    <header className={PAGE_PREVIEW_HEADER_CLASS}>
      <div className={`${PAGE_WIDE_FRAME_CLASS} flex items-center gap-3`}>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold leading-8 text-text-primary">{title}</h1>
          {subtitle && <p className="library-subtitle text-sm text-text-secondary">{subtitle}</p>}
        </div>
        <div className="relative ml-auto min-w-0 max-w-2xl flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-text-muted" />
          <input
            value={query}
            aria-label={placeholder}
            onChange={event => onQueryChange(event.target.value)}
            placeholder={placeholder}
            className="h-10 w-full text-ellipsis rounded-2xl border border-border-color bg-bg-secondary pl-9 pr-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
          />
        </div>
        {action}
        <div className="flex h-10 shrink-0 items-center rounded-full bg-bg-secondary p-1">{children}</div>
      </div>
    </header>
  )
}

export function LibraryViewButton({ active, title, onClick, children }: {
  active: boolean
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" title={title} aria-pressed={active} onClick={onClick} className={`rounded-full p-2 transition-colors ${active ? 'bg-bg-primary text-accent shadow-sm' : 'text-text-muted hover:text-text-primary'}`}>
      {children}
    </button>
  )
}
