import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useParams } from 'react-router-dom'
import { invoke } from '@tauri-apps/api/core'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import clsx from 'clsx'
import {
  Calendar,
  Check,
  ExternalLink,
  GalleryVerticalEnd,
  Heart,
  ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Palette,
  Plus,
  Search,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react'
import { Button } from '../components/ui/Button'
import { usePreviewDismiss } from '../components/features/usePreviewDismiss'
import { PAGE_CONTENT_CLASS, PAGE_WIDE_FRAME_CLASS } from '../components/layout/pageShell'
import { IllustrationGallery } from '../components/features/illustrations/IllustrationGallery'
import { IllustrationTagFilter } from '../components/features/illustrations/IllustrationTagFilter'
import { useIllustrationGallery } from '../features/illustrations/useIllustrationGallery'
import {
  createIllustration,
  createIllustrationId,
} from '../features/illustrations/illustrationService'
import {
  storeIllustrationImage,
  validateIllustrationFile,
} from '../services/media/illustrationMedia'
import type {
  Illustration,
  IllustrationCategory,
  IllustrationTab,
  Oshi,
  Stamp,
  StampInput,
  UpdateIllustrationInput,
} from '../types'
import { formatDate, formatImageSize, getOshiName } from '../features/illustrations/illustrationFormat'
import { SelectMenu } from '../components/ui/SelectMenu'
import { PageLoadingState } from '../components/ui/PageLoadingState'
import { OVERLAY_Z_INDEX } from '../components/ui/overlay'
import { useI18n } from '../i18n/useI18n'
import { MOTION_EASING, useMotionTiming, usePageTransition } from '../components/features/themes/uiMotion'
import { fetchStampForTarget, persistStampForTarget } from '../features/stamps/stampService'
import { StampControl } from '../components/features/stamps/StampControl'
import { StampOverlay } from '../components/features/stamps/StampOverlay'
import { StampPlacementLayer } from '../components/features/stamps/StampPlacementLayer'
import { useStampSettingsStore } from '../stores/stampSettingsStore'
import { MediaImage } from '../components/ui/MediaImage'

export { MediaImage } from '../components/ui/MediaImage'

const TABS: { id: IllustrationTab; labelKey: 'illustrations.all' | 'common.official' | 'common.fanart' | 'common.favorites' }[] = [
  { id: 'all', labelKey: 'illustrations.all' },
  { id: 'official', labelKey: 'common.official' },
  { id: 'fanart', labelKey: 'common.fanart' },
  { id: 'favorites', labelKey: 'common.favorites' },
]

export function OshiIllustrationsPage() {
  const { t } = useI18n()
  const { oshiId } = useParams<{ oshiId: string }>()
  const [activeTab, setActiveTab] = useState<IllustrationTab>('all')
  const motionTiming = useMotionTiming()
  const pageTransition = usePageTransition()
  const {
    oshis, illustrations, query, setQuery, sort, setSort, viewMode, setViewMode, filterKey, tagFilter,
    initialLoading, showCreate, setShowCreate, selected, selectedId, setSelectedId,
    load, handleToggleFavorite, handleDelete, handleUpdate,
  } = useIllustrationGallery(
    oshiId ?? '', activeTab === 'official' || activeTab === 'fanart' ? activeTab : undefined, activeTab === 'favorites'
  )

  if (!oshiId) return null

  return (
    <div className="preview-content-area relative flex h-full min-h-0 flex-col overflow-hidden bg-bg-primary">
      <main className={`${PAGE_CONTENT_CLASS} gallery-page`}>
        <div className={`${PAGE_WIDE_FRAME_CLASS} flex h-full flex-col`}>
          <div className="gallery-tabs flex flex-wrap items-end justify-between gap-4 border-b border-border-color">
            <div className="flex gap-6">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={clsx(
                    'relative border-b-2 border-transparent px-1 pb-3 text-sm font-semibold transition-colors',
                    activeTab === item.id
                      ? 'text-accent'
                      : 'text-text-muted hover:text-text-primary'
                  )}
                >
                  {t(item.labelKey)}
                  {activeTab === item.id && (
                    <motion.span
                      layoutId="oshi-illustration-tab-indicator"
                      className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-accent"
                      transition={{ duration: motionTiming.micro, ease: MOTION_EASING.standard }}
                    />
                  )}
                </button>
              ))}
            </div>
            <p className="pb-3 text-sm text-text-muted">{t('illustrations.count', { count: illustrations.length, plural: illustrations.length === 1 ? '' : 's' })}</p>
          </div>

          <div className="gallery-toolbar gallery-controls flex items-center gap-3">
            <div className="relative min-w-0 flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t('illustrations.searchShort')}
                placeholder={t('illustrations.searchShort')}
                className="h-10 w-full text-ellipsis rounded-2xl border border-border-color bg-bg-secondary pl-9 pr-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
              />
            </div>
            <IllustrationTagFilter {...tagFilter} />
            <SelectMenu
              value={sort}
              onChange={(value) => setSort(value as typeof sort)}
              options={[
                { value: 'newest', label: t('notes.newest') },
                { value: 'oldest', label: t('notes.oldest') },
                { value: 'title', label: t('illustrations.titleSort') },
              ]}
              ariaLabel={t('illustrations.sortLabel')}
              buttonClassName="w-[clamp(8.25rem,14cqw,10rem)]"
              menuClassName="w-[196px]"
            />
            <Button size="sm" className="h-10 shrink-0 rounded-full px-4" onClick={() => setShowCreate(true)}>
              <Plus size={16} className="shrink-0" />
              <span className="truncate">{t('illustrations.add')}</span>
            </Button>
            <div className="flex h-10 shrink-0 items-center justify-center rounded-full bg-bg-secondary p-1">
              <IconToggle active={viewMode === 'masonry'} title={t('illustrations.masonryView')} onClick={() => setViewMode('masonry')}><GalleryVerticalEnd size={17} /></IconToggle>
              <IconToggle active={viewMode === 'grid'} title={t('illustrations.gridView')} onClick={() => setViewMode('grid')}><LayoutGrid size={17} /></IconToggle>
              <IconToggle active={viewMode === 'list'} title={t('illustrations.listView')} onClick={() => setViewMode('list')}><List size={17} /></IconToggle>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${activeTab}:${viewMode}`}
              {...pageTransition}
              className="flex min-h-0 flex-1 flex-col"
            >
              {initialLoading ? (
                <PageLoadingState
                  label={t('common.loading')}
                  layout={viewMode === 'list' ? 'rows' : 'cards'}
                  className="flex-1"
                />
              ) : illustrations.length === 0 ? (
                <EmptyState filtered={!!query.trim() || !!tagFilter.value.length || activeTab !== 'all'} onCreate={() => setShowCreate(true)} />
              ) : (
                <IllustrationGallery
                  key={filterKey}
                  mode={viewMode}
                  illustrations={illustrations}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onToggleFavorite={handleToggleFavorite}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <AnimatePresence>{showCreate && (
        <IllustrationCreateModal
          oshiId={oshiId}
          oshis={oshis}
          onClose={() => setShowCreate(false)}
          onCreated={async (created) => {
            setShowCreate(false)
            await load()
            setSelectedId(created.id)
          }}
        />
      )}</AnimatePresence>

      <AnimatePresence initial={false}>
        {selected && (
          <IllustrationDetailDrawer
            key={selected.id}
            illustration={selected}
            oshis={oshis}
            onClose={() => setSelectedId(null)}
            onUpdate={handleUpdate}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDelete}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function IconToggle({ active, title, onClick, children }: { active: boolean; title: string; onClick: () => void; children: React.ReactNode }) {
  const motionTiming = useMotionTiming()
  return (
    <button type="button" title={title} aria-pressed={active} onClick={onClick} className={`relative rounded-lg p-2 transition-colors ${active ? 'text-accent' : 'text-text-muted hover:text-text-primary'}`}>
      {active && (
        <motion.span
          layoutId="oshi-illustration-view-indicator"
          className="absolute inset-0 rounded-lg bg-bg-primary shadow-sm"
          transition={{ duration: motionTiming.micro, ease: MOTION_EASING.standard }}
        />
      )}
      <span className="relative z-10 flex">{children}</span>
    </button>
  )
}

export function IllustrationCreateModal({
  oshiId,
  oshis,
  onClose,
  onCreated,
}: {
  oshiId: string
  oshis: Oshi[]
  onClose: () => void
  onCreated: (illustration: Illustration) => void
}) {
  const { t } = useI18n()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const timing = useMotionTiming()
  const present = useIsPresent()
  const [file, setFile] = useState<File | null>(null)
  const [selectedOshiId, setSelectedOshiId] = useState(oshiId)
  const [previewUrl, setPreviewUrl] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<IllustrationCategory>('official')
  const [date, setDate] = useState('')
  const [artist, setArtist] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function handleFile(value: File | null) {
    setError('')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    if (!value) {
      setFile(null)
      setPreviewUrl('')
      return
    }
    const validation = validateIllustrationFile(value)
    if (validation) {
      setError(validation.includes('20 MB') ? t('illustrations.validation.size') : t('illustrations.validation.supported'))
      return
    }
    setFile(value)
    setPreviewUrl(URL.createObjectURL(value))
    if (!title.trim()) {
      setTitle(value.name.replace(/\.[^.]+$/, ''))
    }
  }

  async function handleSave() {
    if (!file) {
      setError(t('illustrations.validation.chooseImageFirst'))
      return
    }
    setSaving(true)
    setError('')
    try {
      const id = createIllustrationId()
      const stored = await storeIllustrationImage(file, id)
      const created = await createIllustration({
        id,
        oshi_id: selectedOshiId || null,
        category,
        title: title.trim() || t('common.untitled'),
        date: date || null,
        artist: artist.trim(),
        source_url: sourceUrl.trim(),
        tags: parseTagInput(tags),
        description: description.trim(),
        ...stored,
      })
      onCreated(created)
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.div inert={!present} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={{ duration: present ? timing.viewEnter : timing.viewExit }} className="page-band fixed inset-0 flex items-center justify-center bg-bg-primary/70 py-[var(--page-block-gap)] backdrop-blur-sm" style={{ zIndex: OVERLAY_Z_INDEX.modal }}>
      <motion.div initial={{ scale: timing.viewEnter ? 0.975 : 1, y: timing.viewEnter ? 8 : 0 }} animate={{ scale: 1, y: 0 }} exit={{ scale: timing.viewExit ? 0.99 : 1, y: timing.viewExit ? 4 : 0 }} transition={{ duration: present ? timing.viewEnter : timing.viewExit, ease: MOTION_EASING.enter }} className="grid h-full max-h-[780px] w-full max-w-[920px] min-h-0 overflow-hidden rounded-3xl border border-border-color bg-bg-primary shadow-glass md:grid-cols-[minmax(0,1fr)_min(55%,360px)]">
        <div className="hidden min-h-0 bg-bg-secondary/40 p-4 md:block">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="h-full w-full rounded-2xl object-contain" />
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-dashed border-border-color text-text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <Upload size={34} />
              <span className="mt-3 text-sm font-semibold">{t('illustrations.chooseImage')}</span>
              <span className="mt-1 text-xs">{t('illustrations.imageHelp')}</span>
            </button>
          )}
        </div>

        <div className="flex h-full min-h-0 flex-col overflow-hidden p-5">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft/25 text-accent">
              <ImageIcon size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-text-primary">{t('illustrations.add')}</h2>
              <p className="text-xs text-text-muted">{t('illustrations.addDescription')}</p>
            </div>
            <button type="button" onClick={onClose} className="rounded-xl p-2 text-text-muted hover:bg-bg-tertiary hover:text-text-primary" title={t('common.cancel')}>
              <X size={18} />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => handleFile(event.target.files?.[0] || null)}
          />
          <div className="mb-4 md:hidden">
            {previewUrl ? (
              <img src={previewUrl} alt="" className="max-h-48 w-full rounded-2xl bg-bg-secondary/40 object-contain" />
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-40 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-border-color bg-bg-secondary/40 text-text-muted transition-colors hover:border-accent hover:text-accent"
              >
                <Upload size={28} />
                <span className="mt-2 text-sm font-semibold">{t('illustrations.chooseImage')}</span>
                <span className="mt-1 text-xs">{t('illustrations.imageHelp')}</span>
              </button>
            )}
          </div>
          {previewUrl && (
            <Button variant="secondary" size="sm" className="mb-4 w-full" onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} />
              {t('illustrations.changeImage')}
            </Button>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <OshiSelectField
              label={t('illustrations.belongsTo')}
              value={selectedOshiId}
              oshis={oshis}
              onChange={setSelectedOshiId}
            />
            <IllustrationFormFields
              title={title}
              category={category}
              date={date}
              artist={artist}
              sourceUrl={sourceUrl}
              tags={tags}
              description={description}
              onTitleChange={setTitle}
              onCategoryChange={setCategory}
              onDateChange={setDate}
              onArtistChange={setArtist}
              onSourceUrlChange={setSourceUrl}
              onTagsChange={setTags}
              onDescriptionChange={setDescription}
            />

            {error && <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</p>}
          </div>

          <div className="-mx-5 mt-4 flex shrink-0 gap-2 border-t border-border-color bg-bg-primary px-5 pt-4">
            <Button className="flex-1" disabled={saving} onClick={handleSave}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {saving ? t('journalInspector.saving') : t('journalEditor.setup.save')}
            </Button>
            <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

export function IllustrationDetailDrawer({
  illustration,
  oshis,
  onClose,
  onUpdate,
  onToggleFavorite,
  onDelete,
}: {
  illustration: Illustration
  oshis: Oshi[]
  onClose: () => void
  onUpdate: (id: string, input: UpdateIllustrationInput) => void | Promise<void>
  onToggleFavorite: (id: string) => void
  onDelete: (illustration: Illustration) => void
}) {
  const { t } = useI18n()
  const drawer = useRef<HTMLElement>(null)
  const present = useIsPresent()
  usePreviewDismiss(drawer, onClose)
  const motionSeconds = useMotionTiming().viewEnter
  const [editing, setEditing] = useState(false)
  const [selectedOshiId, setSelectedOshiId] = useState(illustration.oshi_id || '')
  const [title, setTitle] = useState(illustration.title)
  const [category, setCategory] = useState<IllustrationCategory>(illustration.category)
  const [date, setDate] = useState(toDateInput(illustration.date))
  const [artist, setArtist] = useState(illustration.artist)
  const [sourceUrl, setSourceUrl] = useState(illustration.source_url)
  const [tags, setTags] = useState(illustration.tags.join(', '))
  const [description, setDescription] = useState(illustration.description)
  const [showPreview, setShowPreview] = useState(false)
  const [stampDraft, setStampDraft] = useState<Stamp | StampInput | null>(null)
  const [stampPlacementDraft, setStampPlacementDraft] = useState<StampInput | null>(null)
  const stampSoundEnabled = useStampSettingsStore((s) => s.soundEnabled)

  useEffect(() => {
    setEditing(false)
    setSelectedOshiId(illustration.oshi_id || '')
    setTitle(illustration.title)
    setCategory(illustration.category)
    setDate(toDateInput(illustration.date))
    setArtist(illustration.artist)
    setSourceUrl(illustration.source_url)
    setTags(illustration.tags.join(', '))
    setDescription(illustration.description)
    setStampPlacementDraft(null)
    fetchStampForTarget('illustration', illustration.id).then(setStampDraft).catch(() => setStampDraft(null))
  }, [illustration])

  async function handleSave() {
    await onUpdate(illustration.id, {
      title: title.trim() || t('common.untitled'),
      oshi_id: selectedOshiId || null,
      category,
      date: date || null,
      artist: artist.trim(),
      source_url: sourceUrl.trim(),
      tags: parseTagInput(tags),
      description: description.trim(),
    })
    setStampDraft(await persistStampForTarget('illustration', illustration.id, stampDraft))
    setEditing(false)
  }

  function handleStampPlace(value: StampInput) {
    setStampDraft(value)
  }

  async function handleOpenSource() {
    const url = normalizeWebUrl(illustration.source_url)
    if (!url) return
    try {
      await invoke('open_external_url', { url })
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  const previewOverlay = typeof document === 'undefined' ? null : createPortal(
    <AnimatePresence>
      {showPreview && (
        <motion.div
          data-preview-overlay
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: motionSeconds, ease: 'easeOut' }}
          className="fixed inset-0 flex items-center justify-center bg-black/82 p-5 backdrop-blur-sm"
          style={{ zIndex: OVERLAY_Z_INDEX.fullscreen }}
          onClick={() => setShowPreview(false)}
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              setShowPreview(false)
            }}
            className="absolute right-5 top-5 rounded-full border border-white/20 bg-white/12 p-3 text-white shadow-lg transition-colors hover:bg-white/20"
            title={t('illustrations.preview.close')}
            aria-label={t('illustrations.preview.close')}
          >
            <X size={22} />
          </button>
          <motion.div
            initial={{ opacity: 0, scale: motionSeconds === 0 ? 1 : 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: motionSeconds === 0 ? 1 : 0.98 }}
            transition={{ duration: motionSeconds, ease: 'easeOut' }}
            className="relative max-h-full max-w-full overflow-hidden rounded-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <MediaImage
              path={illustration.original_path}
              alt={illustration.title || illustration.original_filename}
              className="max-h-[calc(100vh-56px)] max-w-[calc(100vw-56px)] rounded-xl object-contain shadow-2xl"
            />
            <StampOverlay stamp={stampDraft} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )

  return (
    <motion.aside
      ref={drawer}
      inert={!present}
      initial={{ opacity: 0, x: motionSeconds === 0 ? 0 : 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: motionSeconds === 0 ? 0 : 28, pointerEvents: 'none' }}
      transition={{ duration: motionSeconds, ease: 'easeOut' }}
      className="illustration-detail-drawer absolute right-0 top-0 flex h-full w-[min(440px,100%)] flex-col border-l border-border-color bg-bg-primary shadow-2xl transform-gpu will-change-[transform,opacity]"
      style={{ zIndex: OVERLAY_Z_INDEX.drawer }}
    >
      <div className="flex items-center gap-3 border-b border-border-color p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-accent-soft/25 text-accent">
          <Palette size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-text-muted">{t('illustrations.detailType')}</p>
          <h2 className="truncate text-base font-bold text-text-primary">{illustration.title || t('common.untitled')}</h2>
        </div>
        <button type="button" onClick={onClose} className="rounded-xl p-2 text-text-muted hover:bg-bg-tertiary hover:text-text-primary" title={t('common.cancel')}>
          <X size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="bg-bg-secondary/40 p-4">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="relative block w-full overflow-hidden rounded-2xl focus:outline-none focus:ring-2 focus:ring-accent-soft"
            title={t('illustrations.preview.open')}
            aria-label={t('illustrations.preview.open')}
          >
            <MediaImage path={illustration.original_path} alt={illustration.title} className="max-h-[420px] w-full rounded-2xl object-contain" />
            <StampOverlay stamp={stampDraft} />
            {editing && (
              <StampPlacementLayer
                active={Boolean(stampPlacementDraft)}
                stamp={stampPlacementDraft}
                soundEnabled={stampSoundEnabled}
                onPlace={handleStampPlace}
                onComplete={() => setStampPlacementDraft(null)}
                onCancel={() => setStampPlacementDraft(null)}
              />
            )}
          </button>
        </div>
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(illustration.id)}
              className={clsx(
                'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                illustration.favorite
                  ? 'border-pink-200 bg-pink-50 text-pink-500'
                  : 'border-border-color text-text-muted hover:text-pink-500'
              )}
            >
              <Heart size={16} fill={illustration.favorite ? 'currentColor' : 'none'} />
              {t('illustrations.favorite')}
            </button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setStampPlacementDraft(null)
                setEditing(!editing)
              }}
            >
              {editing ? <X size={15} /> : <Palette size={15} />}
              {editing ? t('illustrations.cancelEdit') : t('illustrations.edit')}
            </Button>
            <Button variant="ghost" size="sm" className="text-red-500" onClick={() => onDelete(illustration)}>
              <Trash2 size={15} />
              {t('illustrations.delete')}
            </Button>
          </div>

          {editing ? (
            <>
              <OshiSelectField
                label={t('illustrations.belongsTo')}
                value={selectedOshiId}
                oshis={oshis}
                onChange={setSelectedOshiId}
              />
              <IllustrationFormFields
                title={title}
                category={category}
                date={date}
                artist={artist}
                sourceUrl={sourceUrl}
                tags={tags}
                description={description}
                onTitleChange={setTitle}
                onCategoryChange={setCategory}
                onDateChange={setDate}
                onArtistChange={setArtist}
                onSourceUrlChange={setSourceUrl}
                onTagsChange={setTags}
                onDescriptionChange={setDescription}
              />
              <StampControl
                value={stampDraft}
                onClear={() => {
                  setStampDraft(null)
                  setStampPlacementDraft(null)
                }}
                onStartPlacement={setStampPlacementDraft}
                onCancelPlacement={() => setStampPlacementDraft(null)}
                placing={Boolean(stampPlacementDraft)}
              />
              <Button className="w-full" onClick={handleSave}>
                <Check size={16} />
                {t('illustrations.saveChanges')}
              </Button>
            </>
          ) : (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-text-primary">{illustration.title || t('common.untitled')}</h3>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                  {illustration.category === 'official' ? t('common.official') : t('common.fanart')}
                </span>
                {illustration.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-bg-tertiary px-3 py-1 text-xs text-text-secondary">#{tag}</span>
                ))}
              </div>
              <MetadataRow icon={<Calendar size={15} />} label={t('illustrations.date')} value={formatDate(illustration.date || illustration.created_at)} />
              <MetadataRow icon={<UserRound size={15} />} label={t('illustrations.belongsTo')} value={getOshiName(oshis, illustration.oshi_id, t('illustrations.noOshi'), t('illustrations.unknownOshi'))} />
              <MetadataRow icon={<UserRound size={15} />} label={t('illustrations.artist')} value={illustration.artist || t('common.unknownArtist')} />
              <MetadataRow icon={<ImageIcon size={15} />} label={t('illustrations.file')} value={`${illustration.original_filename} ${formatImageSize(illustration)}`} />
              {illustration.source_url && (
                <button type="button" onClick={handleOpenSource} className="flex w-full items-center gap-3 rounded-xl border border-border-color px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:border-accent hover:text-accent">
                  <ExternalLink size={15} />
                  <span className="min-w-0 flex-1 truncate">{formatUrlLabel(illustration.source_url)}</span>
                </button>
              )}
              {illustration.description && (
                <p className="rounded-2xl bg-bg-secondary/50 p-4 text-sm leading-relaxed text-text-secondary">{illustration.description}</p>
              )}
            </div>
          )}
        </div>
      </div>
      {previewOverlay}
    </motion.aside>
  )
}

function IllustrationFormFields({
  title,
  category,
  date,
  artist,
  sourceUrl,
  tags,
  description,
  onTitleChange,
  onCategoryChange,
  onDateChange,
  onArtistChange,
  onSourceUrlChange,
  onTagsChange,
  onDescriptionChange,
}: {
  title: string
  category: IllustrationCategory
  date: string
  artist: string
  sourceUrl: string
  tags: string
  description: string
  onTitleChange: (value: string) => void
  onCategoryChange: (value: IllustrationCategory) => void
  onDateChange: (value: string) => void
  onArtistChange: (value: string) => void
  onSourceUrlChange: (value: string) => void
  onTagsChange: (value: string) => void
  onDescriptionChange: (value: string) => void
}) {
  const { t } = useI18n()
  return (
    <div className="space-y-3">
      <Field label={t('illustrations.formTitle')}>
        <input value={title} onChange={(event) => onTitleChange(event.target.value)} className={fieldClassName} placeholder={t('illustrations.titlePlaceholder')} />
      </Field>
      <Field label={t('illustrations.category')}>
        <div className="grid grid-cols-2 gap-2">
          {(['official', 'fanart'] as IllustrationCategory[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onCategoryChange(item)}
              className={clsx(
                'rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                category === item ? 'border-accent bg-accent-soft text-accent' : 'border-border-color bg-bg-secondary text-text-secondary hover:border-border-hover'
              )}
            >
              {item === 'official' ? t('common.official') : t('common.fanart')}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('illustrations.date')}>
        <input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} className={fieldClassName} />
      </Field>
      <Field label={t('illustrations.artist')}>
        <input value={artist} onChange={(event) => onArtistChange(event.target.value)} className={fieldClassName} placeholder={t('illustrations.artistPlaceholder')} />
      </Field>
      <Field label={t('illustrations.sourceUrl')}>
        <input value={sourceUrl} onChange={(event) => onSourceUrlChange(event.target.value)} className={fieldClassName} placeholder="https://..." />
      </Field>
      <Field label={t('illustrations.tags')}>
        <input value={tags} onChange={(event) => onTagsChange(event.target.value)} className={fieldClassName} placeholder={t('illustrations.tagsPlaceholder')} />
      </Field>
      <Field label={t('illustrations.description')}>
        <textarea value={description} onChange={(event) => onDescriptionChange(event.target.value)} className={`${fieldClassName} h-24 resize-none`} placeholder={t('illustrations.descriptionPlaceholder')} />
      </Field>
    </div>
  )
}

function EmptyState({ onCreate, filtered }: { filtered: boolean; onCreate: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-border-color bg-bg-secondary/25 px-6 py-16 text-center">
      <ImageIcon size={46} className="mb-4 text-accent" />
      <h2 className="text-lg font-semibold text-text-primary">{t(filtered ? 'illustrations.empty.title' : 'illustrations.empty.oshiTitle')}</h2>
      <p className="mt-1 max-w-md text-sm text-text-muted">{t(filtered ? 'illustrations.empty.body' : 'illustrations.empty.oshiBody')}</p>
      <Button className="mt-6" onClick={onCreate}>
        <Plus size={16} />
        {t('illustrations.add')}
      </Button>
    </div>
  )
}

function MetadataRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-text-muted">{icon}</span>
      <span className="w-20 shrink-0 text-text-muted">{label}</span>
      <span className="min-w-0 flex-1 truncate text-text-secondary">{value}</span>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-text-muted">
      {label}
      {children}
    </label>
  )
}

function OshiSelectField({
  label,
  value,
  oshis,
  onChange,
}: {
  label: string
  value: string
  oshis: Oshi[]
  onChange: (value: string) => void
}) {
  const { t } = useI18n()
  return (
    <div className="mb-3 grid gap-1.5 text-xs font-medium text-text-muted">
      {label}
      <SelectMenu
        value={value}
        onChange={onChange}
        options={[
          { value: '', label: t('illustrations.noOshi') },
          ...oshis.map((oshi) => ({ value: oshi.id, label: oshi.name })),
        ]}
        ariaLabel={label}
        className="w-full"
        buttonClassName="w-full rounded-xl text-text-primary"
        menuClassName="w-full"
      />
    </div>
  )
}

const fieldClassName = 'w-full rounded-xl border border-border-color bg-bg-secondary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft'

function parseTagInput(value: string): string[] {
  return Array.from(new Set(value.replace(/\uFF0C/g, ',').split(',').map((tag) => tag.trim()).filter(Boolean)))
}

function toDateInput(value: string | null): string {
  if (!value) return ''
  return value.slice(0, 10)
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

function formatUrlLabel(value: string): string {
  const url = normalizeWebUrl(value)
  if (!url) return value
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}
