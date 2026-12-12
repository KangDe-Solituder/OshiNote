import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { invoke } from '@tauri-apps/api/core'
import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Hash,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Save,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { saveNoteAtomically } from '../features/notes/noteSave'
import { useUnsavedNote } from '../hooks/useUnsavedNote'
import { Modal } from '../components/ui/Modal'
import { Button } from '../components/ui/Button'
import { PageLoadingState } from '../components/ui/PageLoadingState'
import { TipTapEditor } from '../components/editor/TipTapEditor'
import { PAGE_CONTENT_CLASS, PAGE_HEADER_CLASS, PAGE_READING_FRAME_CLASS } from '../components/layout/pageShell'
import { useEditorStore } from '../stores/editorStore'
import { useNoteStore } from '../stores/noteStore'
import { fetchNoteById, fetchNoteImages, getAllTags } from '../features/notes/noteService'
import { createArchive as createArchiveRecord, fetchArchivesByOshi } from '../features/oshis/archiveService'
import { fetchAllOshis } from '../features/oshis/oshiService'
import { fetchStampForTarget } from '../features/stamps/stampService'
import type { Archive, Note, Oshi, Stamp, StampInput } from '../types'
import { SelectMenu } from '../components/ui/SelectMenu'
import { StampControl } from '../components/features/stamps/StampControl'
import { StampOverlay } from '../components/features/stamps/StampOverlay'
import { StampPlacementLayer } from '../components/features/stamps/StampPlacementLayer'
import { useI18n } from '../i18n/useI18n'
import { countTextStats, type TextStats } from '../utils/textStats'
import { useStampSettingsStore } from '../stores/stampSettingsStore'

export function NoteEditorPage() {
  const { t } = useI18n()
  const { oshiId, noteId } = useParams<{ oshiId: string; noteId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const isNew = !noteId || noteId === 'new'
  const defaultBackTo = oshiId ? `/oshis/${oshiId}/notes` : '/notes'
  const backTo = getSafeReturnTo(location.state) || defaultBackTo

  const [title, setTitle] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestions, setTagSuggestions] = useState<{ tag: string; count: number }[]>([])
  const [note, setNote] = useState<Note | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const saveLock = useRef(false)
  const newId = useRef(crypto.randomUUID())
  const [favorite, setFavorite] = useState(false)
  const [selectedOshiId, setSelectedOshiId] = useState(oshiId || '')
  const [archiveId, setArchiveId] = useState('')
  const [archives, setArchives] = useState<Archive[]>([])
  const [showAddArchive, setShowAddArchive] = useState(false)
  const [newArchiveName, setNewArchiveName] = useState('')
  const [archiveError, setArchiveError] = useState('')
  const [oshis, setOshis] = useState<Oshi[]>([])
  const [createdAt, setCreatedAt] = useState(toDateTimeLocalValue(new Date()))
  const [sourceUrl, setSourceUrl] = useState('')
  const [editorContent, setEditorContent] = useState<object | undefined>(undefined)
  const [images, setImages] = useState<string[]>([])
  const [imageError, setImageError] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [stampDraft, setStampDraft] = useState<Stamp | StampInput | null>(null)
  const [stampPlacementDraft, setStampPlacementDraft] = useState<StampInput | null>(null)
  const [textStats, setTextStats] = useState<TextStats>(() => countTextStats(''))

  const editorRef = useRef<{ json: object; text: string }>({ json: createEmptyDoc(), text: '' })
  const imageInputRef = useRef<HTMLInputElement>(null)
  const { deleteNote, toggleFavorite } = useNoteStore()
  const isDirty = useEditorStore((s) => s.isDirty)
  const markSaved = useEditorStore((s) => s.markSaved)
  const markDirty = useEditorStore((s) => s.markDirty)
  const stampSoundEnabled = useStampSettingsStore((s) => s.soundEnabled)

  const protection = useUnsavedNote(isDirty, saving)
  const selectedOshi = oshis.find((oshi) => oshi.id === selectedOshiId)
  const selectedArchive = archives.find((archive) => archive.id === archiveId)
  const openedUrl = normalizeWebUrl(sourceUrl)

  useEffect(() => {
    fetchAllOshis().then(setOshis).catch(() => {})
    getAllTags().then(setTagSuggestions).catch(() => setTagSuggestions([]))
  }, [])

  useEffect(() => {
    let active = true
    if (!selectedOshiId) {
      setArchives([])
      return
    }
    fetchArchivesByOshi(selectedOshiId).then(value => { if (active) setArchives(value) }).catch(() => { if (active) setArchives([]) })
    return () => { active = false }
  }, [selectedOshiId])

  useEffect(() => {
    if (isNew) {
      setTextStats(countTextStats(''))
      setStampDraft(null)
      setStampPlacementDraft(null)
      markSaved()
      setLoading(false)
      return
    }
    if (!noteId) return
    let active = true
    Promise.all([fetchNoteById(noteId), fetchNoteImages(noteId), fetchStampForTarget('note', noteId)]).then(([n, savedImages, savedStamp]) => {
      if (!active) return
      if (n) {
        const parsedContent = parseNoteContent(n.content)
        setNote(n)
        setTitle(n.title)
        setTags(n.tags)
        setFavorite(n.favorite)
        setSelectedOshiId(n.oshi_id || '')
        setArchiveId(n.archive_id || '')
        setCreatedAt(toDateTimeLocalValue(n.created_at))
        setSourceUrl(n.source_url || '')
        setEditorContent(parsedContent)
        editorRef.current = { json: parsedContent, text: n.plain_text }
        setTextStats(countTextStats(n.plain_text || ''))
        setImages(savedImages.map((image) => image.data_url))
        setStampDraft(savedStamp)
        setStampPlacementDraft(null)
      }
      markSaved()
      setLoading(false)
    }).catch(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [noteId, isNew, markSaved])

  async function handleSave() {
    if (saveLock.current || (!isNew && !note)) return
    saveLock.current = true
    setSaving(true)
    setSaveError('')
    const savedRevision = useEditorStore.getState().revision
    const { json, text } = editorRef.current
    const input = { id: isNew ? newId.current : note!.id, oshi_id: selectedOshiId || null,
      archive_id: archiveId || null, title: title || t('noteEditor.untitled'), content: JSON.stringify(json),
      plain_text: text, source_url: sourceUrl.trim(), tags, created_at: fromDateTimeLocalValue(createdAt),
      favorite, images, stamp: stampDraft }
    try {
      await saveNoteAtomically(input)
      const unchanged = savedRevision === useEditorStore.getState().revision
      if (unchanged) markSaved()
      if (isNew && unchanged) {
        protection.allow()
        navigate(selectedOshiId ? `/oshis/${selectedOshiId}/notes/${input.id}` : `/notes/${input.id}`, { replace: true, state: location.state })
      } else if (note) setNote({ ...note, ...input })
    } catch {
      setSaveError(t('noteEditor.saveFailed'))
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  function handleStampPlace(value: StampInput) {
    setStampDraft(value)
    markDirty()
  }

  async function handleDelete() {
    if (!note) return
    if (!confirm(t('noteEditor.deleteConfirm'))) return
    await deleteNote(note.id)
    protection.allow()
    markSaved()
    navigate(backTo)
  }

  async function handleToggleFavorite() {
    if (isNew) {
      setFavorite(!favorite)
      markDirty()
      return
    }
    if (!note) return
    await toggleFavorite(note.id)
    setFavorite(!favorite)
  }

  async function handleCreateArchive(event?: React.FormEvent) {
    event?.preventDefault()
    if (!selectedOshiId) {
      setArchiveError(t('journalEditor.setup.chooseOshi'))
      return
    }
    const name = newArchiveName.trim()
    if (!name) return

    setArchiveError('')
    const archive = await createArchiveRecord(selectedOshiId, name)
    setArchives((current) => [...current, archive])
    setArchiveId(archive.id)
    setNewArchiveName('')
    setShowAddArchive(false)
    markDirty()
  }

  async function handleOpenSourceUrl() {
    if (!openedUrl) return
    try {
      await invoke('open_external_url', { url: openedUrl })
    } catch {
      window.open(openedUrl, '_blank', 'noopener,noreferrer')
    }
  }

  function addTag(tag: string) {
    const newTag = tag.trim()
    if (!newTag) return
    if (!tags.includes(newTag)) {
      setTags([...tags, newTag])
      markDirty()
    }
    setTagInput('')
  }

  function handleAddTag(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault()
      addTag(tagInput)
    }
  }

  function removeTag(tag: string) {
    setTags(tags.filter((t) => t !== tag))
    markDirty()
  }

  async function handleAddImages(files: FileList | null) {
    if (!files) return
    setImageError('')
    const availableSlots = MAX_NOTE_IMAGES - images.length
    const selectedFiles = Array.from(files).slice(0, availableSlots)
    if (selectedFiles.length < files.length) {
      setImageError(`A note can contain up to ${MAX_NOTE_IMAGES} images.`)
    }

    const validFiles = selectedFiles.filter((file) => {
      if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
        setImageError('Only JPEG, PNG, and WebP images are supported.')
        return false
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setImageError(t('noteEditor.imageSize'))
        return false
      }
      return true
    })

    const dataUrls = await Promise.all(validFiles.map(readFileAsDataUrl))
    if (dataUrls.length > 0) {
      setImages((current) => [...current, ...dataUrls])
      markDirty()
    }
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  function removeImage(index: number) {
    setImages((current) => current.filter((_, imageIndex) => imageIndex !== index))
    markDirty()
  }

  function updateOshi(value: string) {
    setSelectedOshiId(value)
    setArchiveId('')
    setShowAddArchive(false)
    setArchiveError('')
    markDirty()
  }

  function updateArchive(value: string) {
    setArchiveId(value)
    markDirty()
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oshiId, title, tags, note, isNew, selectedOshiId, archiveId, createdAt, sourceUrl, images, stampDraft, favorite])

  if (loading) {
    return <PageLoadingState label={t('common.loading')} layout="editor" className="h-full bg-bg-primary" />
  }

  return (
    <div aria-busy={saving} className="flex h-full min-h-0 flex-col bg-bg-primary">
      <Modal open={protection.leaving} onClose={protection.cancel} title={t('noteEditor.unsavedTitle')}>
        <p className="mb-4 text-text-secondary">{t('noteEditor.unsavedBody')}</p>
        <div className="flex justify-end gap-3">
          <Button onClick={protection.cancel}>{t('noteEditor.keepEditing')}</Button>
          <Button disabled={saving} onClick={() => void protection.discard()}>{t('noteEditor.discard')}</Button>
        </div>
      </Modal>
      {saving && <div className="fixed inset-0 z-[80] cursor-wait" aria-label={t('noteEditor.saving')} />}
      {saveError && <p role="alert" className="px-6 py-2 text-red-400">{saveError}</p>}
      <header className={`${PAGE_HEADER_CLASS} gap-4`}>
        <Link
          to={backTo}
          className="rounded-lg p-2 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-primary"
          title={t('topbar.back')}
        >
          <ArrowLeft size={22} />
        </Link>

        <div className="min-w-0 flex-1">
          <input
            placeholder={t('noteEditor.title')}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              markDirty()
            }}
            className="w-full bg-transparent text-3xl font-bold leading-tight text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        {isDirty && <span className="hidden text-xs text-text-muted sm:inline">{t('noteEditor.unsavedTitle')}</span>}
        <button
          onClick={handleToggleFavorite}
          className={`rounded-xl p-2.5 transition-colors ${
            favorite ? 'bg-yellow-500/15 text-yellow-400' : 'text-text-muted hover:bg-bg-secondary hover:text-text-primary'
          }`}
          aria-pressed={favorite}
          title={t('journalCreate.filter.favorite')}
        >
          <Star size={20} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        {!isNew && (
          <button
            onClick={handleDelete}
            className="rounded-xl p-2.5 text-text-muted transition-colors hover:bg-red-500/10 hover:text-red-400"
            title={t('common.delete')}
          >
            <Trash2 size={20} />
          </button>
        )}
        <Button onClick={handleSave} disabled={saving} className="rounded-2xl px-5">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? t('noteEditor.saving') : t('common.save')}
        </Button>
      </header>

      <div className="note-workspace relative flex min-h-0 flex-1 overflow-hidden">
        <main className={`min-w-0 ${PAGE_CONTENT_CLASS} transition-[padding] duration-[var(--ui-motion-duration)] ease-out`}>
          <div className={PAGE_READING_FRAME_CLASS}>
            {images.length > 0 && (
              <section className="mb-7 overflow-hidden rounded-2xl border border-border-color bg-bg-secondary/25">
                <div className="relative aspect-[16/6] min-h-52 overflow-hidden bg-bg-tertiary">
                  <img src={images[0]} alt={t('noteEditor.attachments')} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-black/45 px-3 py-2 text-sm text-white backdrop-blur transition-colors hover:bg-black/60"
                  >
                    <ImagePlus size={16} />
                    {t('noteEditor.addImage')}
                  </button>
                </div>
              </section>
            )}

            <section className="relative overflow-hidden rounded-2xl border border-border-color bg-bg-primary/70 shadow-sm shadow-black/5">
              <div className="relative h-[calc(100vh-2.5rem-82px-2*var(--page-block-gap))] min-h-[420px]">
                <TipTapEditor
                  key={isNew ? 'new' : note?.id}
                  content={editorContent}
                  afterToolbar={(
                    <div className="border-b border-border-color bg-bg-secondary/10 px-4 py-3">
                      <MetaSummary
                        createdAt={createdAt}
                        oshiName={selectedOshi?.name || t('notes.unassignedOshi')}
                        archiveName={selectedArchive?.name || t('common.unfiled')}
                        sourceUrl={sourceUrl}
                        hasSourceUrl={Boolean(openedUrl)}
                        textStats={textStats}
                      />
                    </div>
                  )}
                  onUpdate={(json, text) => {
                    editorRef.current = { json, text }
                    setTextStats(countTextStats(text))
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[112px] overflow-hidden">
                  <StampOverlay stamp={stampDraft} />
                  <StampPlacementLayer
                    active={Boolean(stampPlacementDraft)}
                    stamp={stampPlacementDraft}
                    soundEnabled={stampSoundEnabled}
                    onPlace={handleStampPlace}
                    onComplete={() => setStampPlacementDraft(null)}
                    onCancel={() => setStampPlacementDraft(null)}
                  />
                </div>
              </div>
            </section>
          </div>
        </main>

        <aside
          className={`note-details relative min-h-0 shrink-0 border-l border-border-color bg-bg-secondary/20 transition-[width] duration-[var(--ui-motion-duration)] ease-out ${
            detailsOpen ? 'w-[360px]' : 'w-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setDetailsOpen((open) => !open)}
            className="absolute left-0 top-7 z-20 flex h-11 w-8 -translate-x-full items-center justify-center rounded-l-2xl border border-r-0 border-border-color bg-bg-primary text-text-muted shadow-sm transition-colors hover:text-accent"
            aria-expanded={detailsOpen}
            title={t(detailsOpen ? 'nav.collapseSection' : 'nav.expandSection', { title: t('noteEditor.details') })}
            aria-label={t('noteEditor.details')}
          >
            {detailsOpen ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>

          <div inert={!detailsOpen} className="h-full w-[360px] overflow-y-auto p-5">
            <div className="space-y-4">
              <DetailsPanel
                selectedOshiId={selectedOshiId}
                archiveId={archiveId}
                createdAt={createdAt}
                sourceUrl={sourceUrl}
                oshis={oshis}
                archives={archives}
                openedUrl={openedUrl}
                showAddArchive={showAddArchive}
                newArchiveName={newArchiveName}
                archiveError={archiveError}
                onOshiChange={updateOshi}
                onArchiveChange={updateArchive}
                onCreatedAtChange={(value) => {
                  setCreatedAt(value)
                  markDirty()
                }}
                onSourceUrlChange={(value) => {
                  setSourceUrl(value)
                  markDirty()
                }}
                onOpenSourceUrl={handleOpenSourceUrl}
                onShowAddArchive={() => setShowAddArchive(true)}
                onNewArchiveNameChange={(value) => {
                  setNewArchiveName(value)
                  setArchiveError('')
                }}
                onCreateArchive={handleCreateArchive}
                onCancelCreateArchive={() => {
                  setShowAddArchive(false)
                  setNewArchiveName('')
                  setArchiveError('')
                }}
              />

              <TagsPanel
                tags={tags}
                tagInput={tagInput}
                suggestions={tagSuggestions}
                onTagInputChange={setTagInput}
                onAddTag={handleAddTag}
                onSelectSuggestion={addTag}
                onRemoveTag={removeTag}
              />

              <AttachmentsPanel
                images={images}
                imageError={imageError}
                imageInputRef={imageInputRef}
                onAddImages={handleAddImages}
                onRemoveImage={removeImage}
              />

              <StampControl
                value={stampDraft}
                onClear={() => {
                  setStampDraft(null)
                  setStampPlacementDraft(null)
                  markDirty()
                }}
                onStartPlacement={setStampPlacementDraft}
                onCancelPlacement={() => setStampPlacementDraft(null)}
                placing={Boolean(stampPlacementDraft)}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

interface MetaSummaryProps {
  createdAt: string
  oshiName: string
  archiveName: string
  sourceUrl: string
  hasSourceUrl: boolean
  textStats: TextStats
}

function MetaSummary({ createdAt, oshiName, archiveName, sourceUrl, hasSourceUrl, textStats }: MetaSummaryProps) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
      <MetaChip icon={<CalendarClock size={15} />} label={formatDateTimeChip(createdAt)} />
      <MetaChip icon={<FolderOpen size={15} />} label={archiveName} />
      <MetaChip icon={<UserRound size={15} />} label={oshiName} />
      {sourceUrl && <MetaChip icon={<Link2 size={15} />} label={hasSourceUrl ? formatUrlHost(sourceUrl) : t('noteEditor.invalidUrl')} />}
      <MetaChip icon={<Hash size={15} />} label={t('notes.stats.characters', { count: textStats.characters })} />
      <MetaChip icon={<FileText size={15} />} label={t('notes.stats.words', { count: textStats.words })} />
    </div>
  )
}

function MetaChip({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 px-1 py-1 text-xs text-text-secondary">
      <span className="shrink-0 text-text-muted">{icon}</span>
      <span className="truncate">{label}</span>
    </span>
  )
}

function getSafeReturnTo(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null
  const returnTo = (state as { returnTo?: unknown }).returnTo
  return typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : null
}

interface DetailsPanelProps {
  selectedOshiId: string
  archiveId: string
  createdAt: string
  sourceUrl: string
  oshis: Oshi[]
  archives: Archive[]
  openedUrl: string | null
  showAddArchive: boolean
  newArchiveName: string
  archiveError: string
  onOshiChange: (value: string) => void
  onArchiveChange: (value: string) => void
  onCreatedAtChange: (value: string) => void
  onSourceUrlChange: (value: string) => void
  onOpenSourceUrl: () => void
  onShowAddArchive: () => void
  onNewArchiveNameChange: (value: string) => void
  onCreateArchive: (event?: React.FormEvent) => void
  onCancelCreateArchive: () => void
}

function DetailsPanel(props: DetailsPanelProps) {
  const { t } = useI18n()
  return (
    <Panel title={t('noteEditor.details')}>
      <FieldLabel icon={<UserRound size={15} />} label={t('journalEditor.setup.oshi')}>
        <SelectMenu
          value={props.selectedOshiId}
          onChange={props.onOshiChange}
          options={[
            { value: '', label: t('notes.unassignedOshi') },
            ...props.oshis.map((oshi) => ({ value: oshi.id, label: oshi.name })),
          ]}
          ariaLabel={t('journalEditor.setup.oshi')}
          className="w-full"
          buttonClassName="w-full rounded-xl text-text-primary"
          menuClassName="w-full"
        />
      </FieldLabel>

      <FieldLabel icon={<FolderOpen size={15} />} label={t('calendar.archiveLabel')}>
        <div className="flex gap-2">
          <SelectMenu
            value={props.archiveId}
            onChange={props.onArchiveChange}
            disabled={!props.selectedOshiId}
            options={[
              { value: '', label: t('common.unfiled') },
              ...props.archives.map((archive) => ({ value: archive.id, label: archive.name })),
            ]}
            ariaLabel={t('calendar.archiveLabel')}
            className="min-w-0 flex-1"
            buttonClassName="w-full rounded-xl text-text-primary"
            menuClassName="w-full"
          />
          <button
            type="button"
            onClick={props.onShowAddArchive}
            disabled={!props.selectedOshiId}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-color text-text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
            title={t('notes.archive.create')}
          >
            <Plus size={16} />
          </button>
        </div>
      </FieldLabel>

      {props.showAddArchive && (
        <form onSubmit={props.onCreateArchive} className="flex gap-2">
          <input
            value={props.newArchiveName}
            onChange={(e) => props.onNewArchiveNameChange(e.target.value)}
            placeholder={t('notes.archive.namePlaceholder')}
            autoFocus
            className={fieldClassName}
          />
          <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-color text-text-muted hover:text-accent" title={t('notes.archive.create')}>
            <Check size={16} />
          </button>
          <button type="button" onClick={props.onCancelCreateArchive} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-color text-text-muted hover:text-text-primary" title={t('common.cancel')}>
            <X size={16} />
          </button>
        </form>
      )}
      {props.archiveError && <p className="-mt-1 text-xs text-red-400">{props.archiveError}</p>}

      <FieldLabel icon={<CalendarClock size={15} />} label={t('noteEditor.streamDate')}>
        <input
          type="datetime-local"
          value={props.createdAt}
          onChange={(e) => props.onCreatedAtChange(e.target.value)}
          className={fieldClassName}
        />
      </FieldLabel>

      <FieldLabel icon={<Link2 size={15} />} label={t('noteEditor.streamUrl')}>
        <div className="flex gap-2">
          <input
            type="url"
            value={props.sourceUrl}
            onChange={(e) => props.onSourceUrlChange(e.target.value)}
            placeholder={t('noteEditor.streamUrl')}
            className={fieldClassName}
          />
          <button
            type="button"
            onClick={props.onOpenSourceUrl}
            disabled={!props.openedUrl}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-color text-text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
            title={t('noteEditor.openUrl')}
          >
            <ExternalLink size={16} />
          </button>
        </div>
      </FieldLabel>
    </Panel>
  )
}

interface TagsPanelProps {
  tags: string[]
  tagInput: string
  suggestions: { tag: string; count: number }[]
  onTagInputChange: (value: string) => void
  onAddTag: (event: React.KeyboardEvent) => void
  onSelectSuggestion: (tag: string) => void
  onRemoveTag: (tag: string) => void
}

function TagsPanel({ tags, tagInput, suggestions, onTagInputChange, onAddTag, onSelectSuggestion, onRemoveTag }: TagsPanelProps) {
  const { t } = useI18n()
  const filteredSuggestions = suggestions
    .filter(({ tag }) => {
      const query = tagInput.trim().toLowerCase()
      if (tags.includes(tag)) return false
      if (!query) return false
      return tag.toLowerCase().includes(query)
    })
    .slice(0, 5)

  return (
    <Panel title={t('nav.tags')}>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">
            <span className="truncate">{tag}</span>
            <button type="button" onClick={() => onRemoveTag(tag)} className="rounded-full p-0.5 hover:bg-accent/10" title={`${t('common.delete')} ${tag}`}>
              <X size={12} />
            </button>
          </span>
        ))}
        {tags.length === 0 && <p className="text-sm text-text-muted">{t('tags.empty.title')}</p>}
      </div>
      <input
        placeholder={t('noteEditor.tagHint')}
        value={tagInput}
        onChange={(e) => onTagInputChange(e.target.value)}
        onKeyDown={onAddTag}
        className={`${fieldClassName} border-dashed`}
      />
      {filteredSuggestions.length > 0 && (
        <div className="rounded-xl border border-border-color bg-bg-secondary/60 p-2">
          <p className="mb-1.5 text-[11px] font-medium text-text-muted">{t('notes.tagSuggestions')}</p>
          <div className="flex flex-wrap gap-1.5">
            {filteredSuggestions.map(({ tag, count }) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectSuggestion(tag)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border-color bg-bg-primary/70 px-2.5 py-1 text-xs text-text-secondary transition-colors hover:border-accent hover:text-accent"
              >
                <span className="truncate">#{tag}</span>
                <span className="text-text-muted">({count})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

interface AttachmentsPanelProps {
  images: string[]
  imageError: string
  imageInputRef: React.RefObject<HTMLInputElement | null>
  onAddImages: (files: FileList | null) => void
  onRemoveImage: (index: number) => void
}

function AttachmentsPanel({ images, imageError, imageInputRef, onAddImages, onRemoveImage }: AttachmentsPanelProps) {
  const { t } = useI18n()
  return (
    <Panel title={t('noteEditor.attachments')}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(event) => onAddImages(event.target.files)}
      />
      <div className="grid grid-cols-3 gap-2">
        {images.map((image, index) => (
          <div key={`${image.slice(0, 48)}-${index}`} className="group relative aspect-square overflow-hidden rounded-xl border border-border-color bg-bg-tertiary">
            <img src={image} alt={`${t('noteEditor.attachments')} ${index + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onRemoveImage(index)}
              className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
              title={t('noteEditor.removeImage')}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          className="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-color text-sm text-text-muted transition-colors hover:border-accent hover:text-accent"
        >
          <ImagePlus size={20} />
          {t('common.add')}
        </button>
      </div>
      {imageError && <p className="text-xs text-red-400">{imageError}</p>}
    </Panel>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border-color bg-bg-primary/75 p-4 shadow-sm shadow-black/5">
      <h2 className="mb-4 text-sm font-semibold text-text-primary">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function FieldLabel({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-text-muted">
      <span className="inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
      {children}
    </label>
  )
}

const fieldClassName = 'min-w-0 flex-1 rounded-xl border border-border-color bg-bg-secondary px-3 py-2 text-sm text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft disabled:opacity-50'

const MAX_NOTE_IMAGES = 12
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function createEmptyDoc(): object {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

function parseNoteContent(content: string): object {
  try {
    const parsed = JSON.parse(content)
    if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return parsed
  } catch {
    // Old drafts may have invalid content; keep a blank editor instead.
  }
  return createEmptyDoc()
}

function toDateTimeLocalValue(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return toDateTimeLocalValue(new Date())
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromDateTimeLocalValue(value: string): string {
  if (!value) return fromDateTimeLocalValue(toDateTimeLocalValue(new Date()))
  const [date, time = '00:00'] = value.split('T')
  return `${date} ${time.length === 5 ? `${time}:00` : time}`
}

function formatDateTimeChip(value: string): string {
  return value.replace('T', ' ')
}

function normalizeWebUrl(value: string): string | null {
  try {
    const trimmed = value.trim()
    if (!trimmed) return null
    const withProtocol = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const url = new URL(withProtocol)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function formatUrlHost(value: string): string {
  const url = normalizeWebUrl(value)
  if (!url) return value
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}
