import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { invoke } from '@tauri-apps/api/core'
import { Edit3, ExternalLink, FileText, ImageIcon, Link2, PenLine, Plus, Tag } from 'lucide-react'
import { OverviewStats } from '../components/features/home/OverviewStats'
import { Button } from '../components/ui/Button'
import { PAGE_CONTENT_CLASS, PAGE_DASHBOARD_FRAME_CLASS } from '../components/layout/pageShell'
import { OshiForm } from '../features/oshis/OshiForm'
import { fetchOshiById, getOshiNoteCount, updateOshi } from '../features/oshis/oshiService'
import { fetchRecentNotesByOshi, getTagsByOshi, type OshiNotePreview } from '../features/notes/noteService'
import { fetchIllustrations, getIllustrationCountByOshi } from '../features/illustrations/illustrationService'
import { useI18n } from '../i18n/useI18n'
import { MediaImage } from '../components/ui/MediaImage'
import { OshiCalendar } from '../components/features/calendar/OshiCalendar'
import { ThisWeekCard } from '../components/features/calendar/ThisWeekCard'
import type { CreateOshiInput, Illustration, Oshi } from '../types'
import { PageLoadingState } from '../components/ui/PageLoadingState'

const RECENT_LIMIT = 8

export function OshiOverviewPage() {
  const { t, locale } = useI18n()
  const { oshiId } = useParams<{ oshiId: string }>()
  const [oshi, setOshi] = useState<Oshi | null>(null)
  const [notes, setNotes] = useState<OshiNotePreview[]>([])
  const [illustrations, setIllustrations] = useState<Illustration[]>([])
  const [stats, setStats] = useState({ notes: 0, illustrations: 0, tags: 0 })
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [calendarRefreshToken, setCalendarRefreshToken] = useState(0)

  useEffect(() => {
    if (!oshiId) return
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [oshiRecord, noteCount, illustrationCount, tags, recentNotes, recentIllustrations] = await Promise.all([
          fetchOshiById(oshiId!),
          getOshiNoteCount(oshiId!),
          getIllustrationCountByOshi(oshiId!),
          getTagsByOshi(oshiId!),
          fetchRecentNotesByOshi(oshiId!, RECENT_LIMIT),
          fetchIllustrations({ oshiId: oshiId!, sort: 'newest', limit: RECENT_LIMIT }),
        ])
        if (cancelled) return
        setOshi(oshiRecord)
        setStats({ notes: noteCount, illustrations: illustrationCount, tags: tags.length })
        setNotes(recentNotes)
        setIllustrations(recentIllustrations)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [oshiId])

  async function handleUpdate(input: CreateOshiInput) {
    if (!oshiId) return
    await updateOshi(oshiId, input)
    setEditing(false)
    setOshi(await fetchOshiById(oshiId))
  }

  async function openExternal(value: string) {
    const url = normalizeWebUrl(value)
    if (!url) return
    try {
      await invoke('open_external_url', { url })
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  if (loading) {
    return <PageLoadingState label={t('common.loading')} layout="detail" className="h-full bg-bg-primary p-[var(--page-block-gap)]" />
  }

  if (!oshi || !oshiId) {
    return (
      <div className="flex h-full items-center justify-center text-text-muted">
        {t('oshiOverview.notFound')}
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-primary">
      <main className={PAGE_CONTENT_CLASS}>
        <div className={`${PAGE_DASHBOARD_FRAME_CLASS} oshi-overview compact-page-blocks`}>
        <section className="mb-5 rounded-2xl border border-border-color bg-bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-start gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full text-xl font-bold text-white shadow-lg"
              style={{ backgroundColor: oshi.color || '#EC4899' }}
            >
              {oshi.avatar ? <img src={oshi.avatar} alt="" className="h-full w-full object-cover" /> : oshi.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold text-text-primary">{oshi.name}</h1>
              <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-text-secondary">
                {oshi.description || t('common.noDescription')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setEditing(true)}>
                <Edit3 size={16} />
                {t('oshiOverview.editProfile')}
              </Button>
              <Link className="overview-new-note" to={`/oshis/${oshiId}/notes/new`} state={{ returnTo: `/oshis/${oshiId}` }}>
                <PenLine size={16} />
                {t('notes.new')}
              </Link>
            </div>
          </div>

          {oshi.activity_links.length > 0 && (
            <div className="overview-links-grid mt-4">
              {oshi.activity_links.slice(0, 6).map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => openExternal(url)}
                  className="flex min-w-0 items-center gap-2 rounded-xl border border-border-color bg-bg-secondary px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:border-accent hover:text-accent"
                >
                  <Link2 size={15} className="shrink-0" />
                  <span className="truncate">{formatLinkLabel(url)}</span>
                  <ExternalLink size={13} className="ml-auto shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="mb-5">
          <OverviewStats items={[
            { icon: FileText, label: t('nav.notes'), value: stats.notes, to: `/oshis/${oshiId}/notes` },
            { icon: ImageIcon, label: t('nav.illustrations'), value: stats.illustrations, to: `/oshis/${oshiId}/illustrations` },
            { icon: Tag, label: t('nav.tags'), value: stats.tags, to: `/oshis/${oshiId}/tags` },
          ]} />
        </section>

        <div className="overview-content-grid">
          <section className="overview-recent-notes rounded-2xl border border-border-color bg-bg-card p-5">
            <SectionHeader title={t('oshiOverview.recentNotes')} to={`/oshis/${oshiId}/notes`} />
            {notes.length === 0 ? (
              <p className="home-empty">{t('oshiOverview.noNotes')}</p>
            ) : (
              <div className="overview-note-list divide-y divide-border-color">
                {notes.map((note) => (
                  <Link key={note.id} to={`/oshis/${oshiId}/notes/${note.id}`} state={{ returnTo: `/oshis/${oshiId}` }} className="group block py-2.5">
                    <div className="flex items-center gap-3">
                      <time dateTime={note.updated_at} className="w-24 shrink-0 text-xs text-text-secondary">{new Date(note.updated_at).toLocaleDateString(locale)}</time>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-text-primary transition-colors group-hover:text-accent">{note.title || t('common.untitled')}</p>
                        <p className="mt-1 truncate text-xs text-text-secondary">{note.plain_text || t('common.noContent')}</p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="overview-recent-side rounded-2xl border border-border-color bg-bg-card p-5">
            <SectionHeader title={t('oshiOverview.recentIllustrations')} to={`/oshis/${oshiId}/illustrations`} />
            {illustrations.length === 0 ? (
              <EmptyLine text={t('oshiOverview.noIllustrations')} action={t('illustrations.add')} to={`/oshis/${oshiId}/illustrations`} />
            ) : (
              <div className="overview-gallery">
                {illustrations.map((illustration) => (
                  <Link key={illustration.id} aria-label={illustration.title || t('nav.illustrations')} to={`/oshis/${oshiId}/illustrations`} className="relative overflow-hidden rounded-xl bg-bg-tertiary">
                    <MediaImage
                      path={illustration.thumbnail_path || illustration.original_path}
                      fallbackPath={illustration.original_path}
                      alt={illustration.title}
                      className="absolute inset-0 h-full w-full object-cover"
                      reserveHeight={false}
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="overview-calendar-grid mt-5">
          <div className="overview-calendar-main min-w-0">
            <OshiCalendar
              oshi={oshi}
              onOshiUpdated={() => {
                fetchOshiById(oshiId).then((next) => next && setOshi(next)).catch(() => {})
                setCalendarRefreshToken((token) => token + 1)
              }}
            />
          </div>
          <div className="overview-calendar-side min-w-0">
            <ThisWeekCard oshi={oshi} refreshToken={calendarRefreshToken} />
          </div>
        </div>
        </div>
      </main>

      <OshiForm
        open={editing}
        editing={oshi}
        onClose={() => setEditing(false)}
        onSubmit={handleUpdate}
      />
    </div>
  )
}

function SectionHeader({ title, to }: { title: string; to: string }) {
  const { t } = useI18n()
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="font-semibold text-text-primary">{title}</h2>
      <Link to={to} className="text-xs font-semibold text-accent hover:text-accent-hover">{t('common.viewAll')}</Link>
    </div>
  )
}

function EmptyLine({ text, action, to }: { text: string; action: string; to: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border-color p-5 text-center">
      <p className="text-sm text-text-muted">{text}</p>
      <Link to={to} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent">
        <Plus size={15} />
        {action}
      </Link>
    </div>
  )
}

function normalizeWebUrl(value: string): string | null {
  try {
    const withProtocol = /^[a-z]+:\/\//i.test(value) ? value : `https://${value}`
    const url = new URL(withProtocol)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function formatLinkLabel(value: string): string {
  const url = normalizeWebUrl(value)
  if (!url) return value
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}
