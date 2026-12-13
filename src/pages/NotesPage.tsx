import { useNotePagination } from '../features/notes/useNotePagination'
import { NotePagination } from '../components/features/notes/NotePagination'
import { NotePreview, NoteTags } from '../components/features/notes/NotePreview'
import { useEffect, useMemo, useState } from 'react'
import { FileText, Heart, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ADAPTIVE_NOTE_GRID_CLASS, PAGE_CONTENT_CLASS, PAGE_HEADER_CLASS, PAGE_WIDE_FRAME_CLASS } from '../components/layout/pageShell'
import { fetchAllNotes, getAllTags } from '../features/notes/noteService'
import { fetchAllArchives } from '../features/oshis/archiveService'
import { fetchAllOshis } from '../features/oshis/oshiService'
import type { Archive, NoteLibraryItem, NoteOwnershipFilter, NoteSort, Oshi } from '../types'
import { useI18n } from '../i18n/useI18n'
import { SelectMenu } from '../components/ui/SelectMenu'
import { PageLoadingState } from '../components/ui/PageLoadingState'
import { ContentTransition } from '../components/ui/ContentTransition'

export function NotesPage() {
  const { t } = useI18n()
  const [notes, setNotes] = useState<NoteLibraryItem[]>([])
  const [oshis, setOshis] = useState<Oshi[]>([])
  const [archives, setArchives] = useState<Archive[]>([])
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([])
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (!input) { setQuery(''); return }
    const timer = window.setTimeout(() => setQuery(input), 180)
    return () => window.clearTimeout(timer)
  }, [input])
  const [oshiId, setOshiId] = useState('')
  const [archiveId, setArchiveId] = useState('')
  const [tag, setTag] = useState('')
  const [ownership, setOwnership] = useState<NoteOwnershipFilter>('all')
  const [sort, setSort] = useState<NoteSort>('newest')
  const [favorite, setFavorite] = useState(false)
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card')
  const { viewportRef, pageSize, page, setPage } = useNotePagination(
    viewMode, JSON.stringify([archiveId, favorite, oshiId, ownership, query, sort, tag])
  )
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([fetchAllOshis(), fetchAllArchives(), getAllTags()])
      .then(([oshiRows, archiveRows, tagRows]) => {
        setOshis(oshiRows)
        setArchives(archiveRows)
        setTags(tagRows)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!pageSize) return
    let active = true
    fetchAllNotes({
      query,
      oshiId: oshiId || undefined,
      archiveId: archiveId || undefined,
      tag: tag || undefined,
      ownership,
      favorite: favorite || undefined,
      sort,
      page,
      pageSize,
    })
      .then((result) => {
        if (!active) return
        setNotes(result.notes)
        setTotal(result.total)
      })
      .catch(() => {
        if (!active) return
        setNotes([])
        setTotal(0)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [archiveId, favorite, oshiId, ownership, page, pageSize, query, sort, tag])

  const visibleArchives = useMemo(
    () => oshiId ? archives.filter((archive) => archive.oshi_id === oshiId) : archives,
    [archives, oshiId]
  )

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-primary">
      <header className={PAGE_HEADER_CLASS}>
        <div className={`${PAGE_WIDE_FRAME_CLASS} flex items-center justify-between gap-4`}>
          <div>
            <h1 className="text-3xl font-bold text-text-primary">{t('notes.title')}</h1>
            <p className="note-library-subtitle mt-1 text-text-secondary">{t('notes.subtitle')}</p>
          </div>
          <Link to="/notes/new">
            <Button>
              <Plus size={16} />
              {t('notes.new')}
            </Button>
          </Link>
        </div>
      </header>

      <main className={`${PAGE_CONTENT_CLASS} !py-3`}>
        <div className={`${PAGE_WIDE_FRAME_CLASS} flex h-full min-h-[16rem] flex-col`}>

          <div className="note-library-filters mb-4 space-y-3 border-b border-border-color pb-3">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  value={input}
                  aria-label={t('notes.search')}
                  onChange={e => setInput(e.target.value)}
                  placeholder={t('notes.search')}
                  className="w-full rounded-xl border border-border-color bg-bg-secondary py-2.5 pl-9 pr-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
                />
              </div>
              <div className="flex rounded-xl bg-bg-secondary p-1">
                <IconToggle active={viewMode === 'card'} title={t('notes.cardView')} onClick={() => setViewMode('card')}><LayoutGrid size={17} /></IconToggle>
                <IconToggle active={viewMode === 'list'} title={t('notes.listView')} onClick={() => setViewMode('list')}><List size={17} /></IconToggle>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                value={oshiId}
                onChange={(value) => { setOshiId(value); setArchiveId('') }}
                options={[
                  { value: '', label: t('notes.allOshis') },
                  ...oshis.map((oshi) => ({ value: oshi.id, label: oshi.name })),
                ]}
                ariaLabel={t('notes.allOshis')}
                menuClassName="w-[220px]"
              />
              <SelectMenu
                value={archiveId}
                onChange={(value) => { setArchiveId(value) }}
                options={[
                  { value: '', label: t('notes.allArchives') },
                  ...visibleArchives.map((archive) => ({ value: archive.id, label: archive.name })),
                ]}
                ariaLabel={t('notes.allArchives')}
                menuClassName="w-[220px]"
              />
              <SelectMenu
                value={tag}
                onChange={(value) => { setTag(value) }}
                options={[
                  { value: '', label: t('notes.allTags') },
                  ...tags.map((item) => ({ value: item.tag, label: `#${item.tag}` })),
                ]}
                ariaLabel={t('notes.allTags')}
                menuClassName="w-[220px]"
              />
              <SelectMenu
                value={ownership}
                onChange={(value) => { setOwnership(value as NoteOwnershipFilter) }}
                options={[
                  { value: 'all', label: t('notes.anyStatus') },
                  { value: 'unassigned', label: t('notes.unassignedOshi') },
                  { value: 'unfiled', label: t('notes.unfiledArchive') },
                  { value: 'untagged', label: t('notes.noTags') },
                  { value: 'needs-sorting', label: t('notes.needsSorting') },
                ]}
                ariaLabel={t('notes.anyStatus')}
                menuClassName="w-[220px]"
              />
              <SelectMenu
                value={sort}
                onChange={(value) => { setSort(value as NoteSort) }}
                options={[
                  { value: 'newest', label: t('notes.newest') },
                  { value: 'oldest', label: t('notes.oldest') },
                  { value: 'updated', label: t('notes.updated') },
                ]}
                ariaLabel={t('notes.newest')}
                menuClassName="w-[196px]"
              />
              <label className="inline-flex items-center gap-2 rounded-lg border border-border-color bg-bg-secondary px-3 py-2 text-sm text-text-secondary">
                <input type="checkbox" checked={favorite} onChange={(e) => { setFavorite(e.target.checked) }} />
                {t('common.favorites')}
              </label>
            </div>
          </div>

          <div ref={viewportRef} className="note-viewport">
            <ContentTransition changeKey={`${loading}:${viewMode}:${notes.map(note => note.id).join(',')}`}>
              {loading ? (
                <PageLoadingState label={t('common.loading')} layout={viewMode === 'list' ? 'rows' : 'cards'} />
              ) : notes.length === 0 ? (
                <div className="py-20 text-center">
                  <FileText size={46} className="mx-auto mb-4 text-accent-soft" />
                  <h2 className="text-lg font-semibold text-text-primary">{t('notes.empty.title')}</h2>
                  <p className="mt-1 text-sm text-text-muted">{t('notes.empty.body')}</p>
                </div>
              ) : viewMode === 'card' ? (
                <div className={ADAPTIVE_NOTE_GRID_CLASS}>
                  {notes.map((note) => <NoteCard key={note.id} note={note} />)}
                </div>
              ) : (
                <div className="note-rows">
                  {notes.map((note) => <NoteRow key={note.id} note={note} />)}
                </div>
              )}

            </ContentTransition>
          </div>
          <NotePagination page={page} pageSize={pageSize} total={total} setPage={setPage} />
        </div>
      </main>
    </div>
  )
}

function NoteCard({ note }: { note: NoteLibraryItem }) {
  return (
    <Link to={`/notes/${note.id}`} className="flex min-w-0 flex-col justify-between rounded-xl border border-border-color bg-bg-card p-4 transition-shadow hover:shadow-e2 hover:border-border-hover">
      <div className="flex items-start gap-3">
        <OshiAvatar note={note} />
        <NotePreview note={note} />
        {note.favorite && <Heart size={15} className="shrink-0 text-pink-500" fill="currentColor" />}
      </div>
      <NoteMeta note={note} />
    </Link>
  )
}

function NoteRow({ note }: { note: NoteLibraryItem }) {
  const { t } = useI18n()
  return (
    <Link to={`/notes/${note.id}`} className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-1 transition-colors hover:bg-bg-secondary">
      <OshiAvatar note={note} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">{note.title || t('common.untitled')}</span>
      <span className="max-w-[20%] truncate text-xs text-text-muted">{note.oshi_name || t('common.unassigned')}</span>
      <span className="max-w-[20%] truncate text-xs text-text-muted">{note.archive_name || t('common.unfiled')}</span>
      <span className="shrink-0 text-right text-xs text-text-muted">{new Date(note.created_at).toLocaleDateString()}</span>
    </Link>
  )
}

function NoteMeta({ note }: { note: NoteLibraryItem }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-1.5 text-xs text-text-secondary">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <span className="max-w-[35%] truncate rounded-full bg-bg-tertiary px-1.5 py-0.5">{note.oshi_name || t('common.unassigned')}</span>
      {note.archive_name && <span title={note.archive_name} className="max-w-[30%] truncate">{note.archive_name}</span>}
      <NoteTags tags={note.tags} limit={1} />
      </div>
      <span className="ml-auto shrink-0 whitespace-nowrap">{new Date(note.created_at).toLocaleDateString()}</span>
    </div>
  )
}

function OshiAvatar({ note }: { note: NoteLibraryItem }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white" style={{ backgroundColor: note.oshi_color || '#A78BFA' }}>
      {note.oshi_avatar ? <img src={note.oshi_avatar} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" /> : (note.oshi_name?.charAt(0).toUpperCase() || '?')}
    </span>
  )
}

function IconToggle({ active, title, onClick, children }: { active: boolean; title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={title} aria-pressed={active} onClick={onClick} className={`rounded-lg p-2 transition-colors ${active ? 'bg-bg-primary text-accent shadow-sm' : 'text-text-muted hover:text-text-primary'}`}>
      {children}
    </button>
  )
}
