import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { BookOpen, BookPlus, ChevronRight, FileText, Heart, ImageIcon, PenLine, Plus, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { NotebookMark } from '../components/features/home/NotebookMark'
import { useRoutePending } from '../components/layout/routeReveal'
import { OverviewStats } from '../components/features/home/OverviewStats'
import { RecordHeatmap } from '../components/features/home/RecordHeatmap'
import { fetchHomeOverview, type HomeOverview } from '../features/home/homeOverview'
import { getJournalBackgroundPreset } from '../features/journal/journalBackgrounds'
import { useI18n } from '../i18n/useI18n'
import { PAGE_CONTENT_CLASS, PAGE_DASHBOARD_FRAME_CLASS } from '../components/layout/pageShell'

export function HomePage() {
  const { t, locale } = useI18n()
  const [overview, setOverview] = useState<HomeOverview | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [today, setToday] = useState(() => new Date())
  useRoutePending(!overview && !failed)

  useEffect(() => {
    const midnight = new Date(today).setHours(24, 0, 0, 0)
    const timer = window.setTimeout(() => setToday(new Date()), midnight - Date.now())
    return () => window.clearTimeout(timer)
  }, [today])

  useEffect(() => {
    let active = true
    fetchHomeOverview()
      .then(data => { if (active) setOverview(data) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [attempt])

  const needsOshi = overview?.oshis === 0
  const JournalAction = needsOshi ? Plus : BookPlus

  return (
    <div className={`${PAGE_CONTENT_CLASS} home-container`}>
      <div className={`${PAGE_DASHBOARD_FRAME_CLASS} home-overview`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <NotebookMark />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{t('home.title')}</h1>
              <p className="mt-1 text-sm text-text-secondary">{today.toLocaleDateString(locale, { dateStyle: 'full' })}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className="inline-flex items-center gap-2 rounded-lg border border-border-color bg-bg-card px-3 py-2 text-sm font-medium transition-colors hover:border-accent" to={needsOshi ? '/oshis' : '/journal/create'}>
              <JournalAction size={16} />
              {needsOshi ? t('nav.addOshi') : t('journalCreate.title')}
            </Link>
            <Link className="overview-new-note" to="/notes/new" state={{ returnTo: '/' }}>
              <PenLine size={16} />
              {t('notes.new')}
            </Link>
          </div>
        </div>

        <OverviewStats items={[
          { icon: Heart, label: t('home.stats.oshis'), value: overview?.oshis, to: '/oshis' },
          { icon: FileText, label: t('home.stats.notes'), value: overview?.notes, to: '/notes' },
          { icon: ImageIcon, label: t('nav.illustrations'), value: overview?.illustrations, to: '/illustrations' },
          { icon: Tag, label: t('home.stats.tags'), value: overview?.tags, to: '/tags' },
        ]} />

        {failed ? (
          <div role="alert" className="flex items-center justify-center gap-3 py-6 text-sm text-text-secondary">
            {t('home.loadError')}
            <button type="button" className="font-semibold text-accent hover:underline" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>
              {t('common.retry')}
            </button>
          </div>
        ) : overview ? (
          <RecentEntries overview={overview} />
        ) : (
          <div role="status" className="page-loading-placeholder h-48 rounded-2xl"><span className="sr-only">{t('common.loading')}</span></div>
        )}

        <RecordHeatmap key={attempt} today={today} />
      </div>
    </div>
  )
}

function RecentEntries({ overview }: { overview: HomeOverview }) {
  const { t, locale } = useI18n()
  const dateFormat = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
  function updatedAt(value: string) {
    const date = new Date(value.replace(' ', 'T'))
    return <time dateTime={value} title={value} className="shrink-0 text-xs tabular-nums text-text-secondary">
      {Number.isNaN(date.getTime()) ? value.slice(0, 10) : dateFormat.format(date)}
    </time>
  }

  return (
    <div className="home-recents" style={{ '--recent-rows': Math.max(3, overview.recentNotes.length, overview.recentPages.length) } as CSSProperties}>
      <RecentPanel title={t('oshiOverview.recentNotes')} icon={PenLine} to="/notes">
        {overview.recentNotes.length ? overview.recentNotes.map(note => (
          <Link key={note.id} to={`/notes/${note.id}`} state={{ returnTo: '/' }} className="home-entry group">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold group-hover:text-accent">{note.title.trim() || t('common.untitled')}</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary">
                {note.oshi_name && <>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: note.oshi_color || 'var(--color-accent)' }} />
                  <span className="max-w-[42%] shrink-0 truncate">{note.oshi_name}</span>
                  <span>·</span>
                </>}
                <span className="truncate">{note.excerpt || t('common.noContent')}</span>
              </span>
            </span>
            {updatedAt(note.updated_at)}
          </Link>
        )) : <p className="home-empty">{t('home.noNotes')}</p>}
      </RecentPanel>
      <RecentPanel title={t('home.recentPages')} icon={BookOpen} to="/journal">
        {overview.recentPages.length ? overview.recentPages.map(page => (
          <Link key={page.id} to={`/journal/pages/${page.id}/edit?view=1`} className="home-entry group">
            <span aria-hidden="true" className="home-page-swatch" style={getJournalBackgroundPreset(page.background).previewStyle} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold group-hover:text-accent">{page.title.trim() || t('common.untitled')}</span>
              <span className="mt-1 block truncate text-xs text-text-secondary">
                {[page.book_title ?? t('journalHome.loosePage'), page.oshi_name].filter(Boolean).join(' · ')}
              </span>
            </span>
            {updatedAt(page.updated_at)}
          </Link>
        )) : <p className="home-empty">{overview.oshis ? t('journalHome.empty.title') : t('home.empty.body')}</p>}
      </RecentPanel>
    </div>
  )
}

function RecentPanel({ title, icon: Icon, to, children }: { title: string; icon: typeof BookOpen; to: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border-color bg-bg-card px-5 pb-2 pt-4 shadow-e1">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><Icon size={17} className="text-accent" />{title}</h2>
        <Link to={to} className="flex shrink-0 items-center gap-1 py-1 text-xs text-text-secondary transition-colors hover:text-accent">
          {t('common.viewAll')}<ChevronRight size={14} />
        </Link>
      </div>
      <div className="home-recent-list divide-y divide-border-color">{children}</div>
    </section>
  )
}
