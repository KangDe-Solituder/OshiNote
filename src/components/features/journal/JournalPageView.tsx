import { readBlock } from '../../../features/journal/ticketReport'
import { readTicket, ticketInks } from '../../../features/journal/tickets'
import { journalItemToDraftItem } from '../../../features/journal/journalDraftAdapters'
import { updateRegionItems, removeRegionAware } from '../../../features/journal/journalRegionItems'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, BookOpen, Check, FileImage, ImageIcon, ImageDown, LayoutGrid, Loader2, MoreHorizontal, Palette, Plus, Trash2, X } from 'lucide-react'
import { Button } from '../../ui/Button'
import { PAGE_CONTENT_CLASS, PAGE_HEADER_CLASS, PAGE_WIDE_FRAME_CLASS } from '../../layout/pageShell'
import { useJournalStore } from '../../../stores/journalStore'
import { useNoteStore } from '../../../stores/noteStore'
import type { JournalBook, JournalItemWithNote, JournalPage, Stamp } from '../../../types'
import { autoArrangeNotes, clampLayout, getJournalCanvasSize, type JournalLayoutInput } from '../../../features/journal/journalLayout'
import { fetchJournalBooks, fetchJournalItems } from '../../../features/journal/journalService'
import { JournalCanvas } from './JournalCanvas'
import { getPageBackground } from './journalCanvasStyle'
import { JournalStickerPopover } from './JournalStickerPopover'
import type { JournalPopoverAnchor } from './JournalCanvas'
import { usePageTransition, usePanelTransition, usePopoverTransition } from '../themes/uiMotion'
import { useI18n } from '../../../i18n/useI18n'
import { fetchStampForTarget } from '../../../features/stamps/stampService'
import { StampOverlay } from '../stamps/StampOverlay'
import { JOURNAL_BACKGROUND_PRESETS } from '../../../features/journal/journalBackgrounds'
import {
  getFontFamily,
  getImageBottomPadding,
  getImageFrameStyle,
  getImageItemStyleFromPayload,
  getImagePadding,
  getJournalImageItemStyle,
  getJournalNoteCardStyle,
  getNoteCardStyleFromPayload,
  parseStylePayload,
} from '../../../features/journal/journalItemStyles'
import { releaseMediaUrl, resolveMediaUrlWithFallback } from '../../../services/media/illustrationMedia'
import { exportJournalPageImage } from '../../../services/journalExport'
import { describeExportError, JournalExportError } from '../../../services/journalExportError'

interface JournalPageViewProps {
  initialPageId?: string
  oshiId: string
  bookId: string | null
  bookTitle: string
  standalonePostcard?: JournalPage | null
  onBack: () => void
}

type Translate = ReturnType<typeof useI18n>['t']

export function JournalPageView({ initialPageId, oshiId, bookId, bookTitle, standalonePostcard = null, onBack }: JournalPageViewProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const pageTransition = usePageTransition()
  const panelTransition = usePanelTransition()
  const popoverTransition = usePopoverTransition()
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [popoverItemId, setPopoverItemId] = useState<string | null>(null)
  const [popoverAnchor, setPopoverAnchor] = useState<JournalPopoverAnchor | null>(null)
  const [viewingPageId, setViewingPageId] = useState<string | null>(standalonePostcard?.id || initialPageId || null)
  const [previewItemsByPageId, setPreviewItemsByPageId] = useState<Record<string, JournalItemWithNote[]>>({})
  const [stampsByPageId, setStampsByPageId] = useState<Record<string, Stamp | null>>({})
  const [zoom, setZoom] = useState(1)
  const [showPageEditor, setShowPageEditor] = useState(false)
  const [showPageSidebar, setShowPageSidebar] = useState(false)
  const [showPageActions, setShowPageActions] = useState(false)
  const [pageDraft, setPageDraft] = useState({ title: '', description: '', date_label: '', background: 'paper' })
  const [availableBooks, setAvailableBooks] = useState<JournalBook[]>([])
  // Set once the user explicitly opens a page; prevents the mount-time
  // openBook().then(setActivePage(initialPageId)) chain from clobbering it.
  const userPickedPageRef = useRef(false)
  const [exporting, setExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const [exportError, setExportError] = useState('')
  const {
    pages,
    activePageId,
    items,
    loading,
    error,
    openBook,
    setActivePage,
    updatePage,
    deletePage,
    collectPostcard,
    detachPage,
    deletePostcard,
    updateItemLayout,
    updateItemStyle,
    removeItem,
    refreshItems,
  } = useJournalStore()
  const toggleFavorite = useNoteStore((state) => state.toggleFavorite)
  const updateNote = useNoteStore((state) => state.updateNote)

  useEffect(() => {
    let alive = true
    if (bookId) void openBook(bookId, oshiId).then(() => {
      if (alive && initialPageId && !userPickedPageRef.current) void setActivePage(initialPageId, oshiId)
    })
    return () => { alive = false }
  }, [bookId, openBook, oshiId, initialPageId, setActivePage])

  useEffect(() => {
    let alive = true
    fetchJournalBooks(oshiId)
      .then((rows) => {
        if (alive) setAvailableBooks(rows)
      })
      .catch(() => {
        if (alive) setAvailableBooks([])
      })
    return () => { alive = false }
  }, [oshiId])

  useEffect(() => {
    setViewingPageId(standalonePostcard?.id || initialPageId || null)
    setSelectedItemId(null)
    setPopoverItemId(null)
    setPopoverAnchor(null)
    setShowPageSidebar(false)
    userPickedPageRef.current = false
  }, [bookId, standalonePostcard?.id, initialPageId])

  const activePage = useMemo(
    () => pages.find((page) => page.id === activePageId) || pages[0] || null,
    [activePageId, pages]
  )
  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) || null,
    [items, selectedItemId]
  )
  const showPageCanvas = Boolean(standalonePostcard || viewingPageId)

  useEffect(() => {
    let alive = true
    if (pages.length === 0) {
      setPreviewItemsByPageId({})
      setStampsByPageId({})
      return
    }
    Promise.all(pages.map(async (page) => [page.id, await fetchJournalItems(page.id), await fetchStampForTarget('journal_page', page.id)] as const))
      .then((entries) => {
        if (!alive) return
        setPreviewItemsByPageId(Object.fromEntries(entries.map(([pageId, pageItems]) => [pageId, pageItems])))
        setStampsByPageId(Object.fromEntries(entries.map(([pageId, , stamp]) => [pageId, stamp])))
      })
      .catch(() => {
        if (alive) {
          setPreviewItemsByPageId({})
          setStampsByPageId({})
        }
      })
    return () => { alive = false }
  }, [pages])

  useEffect(() => {
    if (!activePageId) return
    setPreviewItemsByPageId((current) => ({ ...current, [activePageId]: items }))
  }, [activePageId, items])

  useEffect(() => {
    if (!activePage) return
    setPageDraft({
      title: activePage.title || t('journalPage.pageNumber', { number: activePage.page_index + 1 }),
      description: activePage.description || '',
      date_label: activePage.date_label || '',
      background: activePage.background || 'paper',
    })
  }, [activePage, t])

  useEffect(() => {
    if (!exportMessage) return
    const timer = window.setTimeout(() => setExportMessage(''), 4000)
    return () => window.clearTimeout(timer)
  }, [exportMessage])

  useEffect(() => { setExportMessage(''); setExportError('') }, [activePageId, viewingPageId])

  async function handleCommitLayout(itemId: string, layout: JournalLayoutInput) {
    const item = items.find((candidate) => candidate.id === itemId)
    if (parseStylePayload(item?.style_payload).locked === true) return
    if (item) await handleInspectorLayout(item, layout)
  }

  async function handleInspectorLayout(item: JournalItemWithNote, layout: JournalLayoutInput & { z_index?: number }) {
    if (parseStylePayload(item.style_payload).locked === true) return
    const drafts = items.flatMap(journalItemToDraftItem)
    const draft = drafts.find(row => row.originItemId === item.id)
    if (!draft) { await updateItemLayout(item.id, layout); return }
    const next = updateRegionItems(drafts, { ...draft, ...layout, zIndex: layout.z_index ?? draft.zIndex })
    await Promise.all(next.map(async row => {
      const previous = drafts.find(old => old.draftId === row.draftId)
      if (!row.originItemId || JSON.stringify(previous) === JSON.stringify(row)) return
      await updateItemLayout(row.originItemId, { x: row.x, y: row.y, width: row.width, height: row.height, rotation: row.rotation, z_index: row.zIndex })
      if (row.stylePayload !== previous?.stylePayload) await updateItemStyle(row.originItemId, { style_payload: row.stylePayload })
    }))
  }

  async function handleAutoArrange() {
    if (!confirm(t('journalPage.autoArrangeConfirm'))) return
    const noteItems = items.filter((item) => item.note && parseStylePayload(item.style_payload).locked !== true)
    const layouts = autoArrangeNotes(noteItems.map((item) => item.note!))
    await Promise.all(items.map((item) => {
      if (!item.note || parseStylePayload(item.style_payload).locked === true) return Promise.resolve()
      const layout = layouts.get(item.note.id)
      if (!layout) return Promise.resolve()
      return updateItemLayout(item.id, {
        ...clampLayout(layout),
        z_index: item.z_index,
      })
    }))
  }

  async function handleToggleFavorite(noteId: string) {
    await toggleFavorite(noteId)
    await refreshItems()
  }

  async function handleUpdateNote(noteId: string, input: Parameters<typeof updateNote>[1]) {
    await updateNote(noteId, input)
    await refreshItems()
  }

  async function handleRemove(itemId: string) {
    const drafts = items.flatMap(journalItemToDraftItem)
    const next = removeRegionAware(drafts, [`existing-${itemId}`])
    await Promise.all(next.map(async row => {
      if (row.originItemId && row.stylePayload !== drafts.find(old => old.draftId === row.draftId)?.stylePayload) await updateItemStyle(row.originItemId, { style_payload: row.stylePayload })
    }))
    await removeItem(itemId)
    if (selectedItemId === itemId) setSelectedItemId(null)
    if (popoverItemId === itemId) setPopoverItemId(null)
    if (popoverItemId === itemId) setPopoverAnchor(null)
  }

  async function handleDeletePage() {
    if (!activePage || !bookId || pages.length <= 1) return
    if (!confirm(t('journalPage.deletePageConfirm', { title: activePage.title || t('journalPage.pageNumber', { number: activePage.page_index + 1 }) }))) return
    setSelectedItemId(null)
    await deletePage(activePage.id, bookId)
    setViewingPageId(null)
  }

  async function handleDeleteStandalonePostcard() {
    if (!activePage || !standalonePostcard) return
    if (!confirm(t('journalPage.deleteLooseConfirm', { title: activePage.title || t('journalPage.untitledLoosePage') }))) return
    await deletePostcard(activePage.id, oshiId)
    onBack()
  }

  async function handleSavePage() {
    if (!activePage) return
    await updatePage(activePage.id, {
      title: pageDraft.title.trim() || t('journalPage.pageNumber', { number: activePage.page_index + 1 }),
      description: pageDraft.description.trim(),
      date_label: pageDraft.date_label.trim(),
      background: pageDraft.background,
    })
    setShowPageEditor(false)
  }

  async function handleCreatePage() {
    if (!bookId) return
    navigate(`/journal/create?bookId=${encodeURIComponent(bookId)}&oshiId=${encodeURIComponent(oshiId)}`)
  }

  async function handleExportImage() {
    if (!activePage || exporting) return
    setExporting(true)
    setExportMessage('')
    setExportError('')
    try {
      const savedTo = await exportJournalPageImage(activePage, items, stampsByPageId[activePage.id] || null, {
        untitled: t('common.untitled'),
        noContent: t('common.noContent'),
      })
      setExportMessage(savedTo ? t('journal.exportDone') : '')
    } catch (error) {
      console.error('Journal image export failed', error)
      const stage = error instanceof JournalExportError ? error.stage : 'render'
      setExportError(`${t('journal.exportFailed')} ${t(`journal.exportStage.${stage}`)}: ${describeExportError(error)}`)
    } finally {
      setExporting(false)
    }
  }

  function handleOpenPage(pageId: string) {
    userPickedPageRef.current = true
    setSelectedItemId(null)
    setViewingPageId(pageId)
    setActivePage(pageId, oshiId)
  }

  function handleBack() {
    if (bookId && showPageCanvas && !standalonePostcard) {
      setSelectedItemId(null)
      setPopoverItemId(null)
      setPopoverAnchor(null)
      setShowPageEditor(false)
      setShowPageActions(false)
      setViewingPageId(null)
      return
    }
    onBack()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-border-color bg-bg-primary/95">
        <div className={`${PAGE_HEADER_CLASS} h-20 border-b-0 ${showPageCanvas ? 'page-full-width' : ''}`}>
          <div className={`${PAGE_WIDE_FRAME_CLASS} flex min-w-0 items-center gap-3`}>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button type="button" onClick={handleBack} className="rounded-lg p-2 text-text-muted hover:bg-bg-tertiary hover:text-text-primary" title={bookId && showPageCanvas && !standalonePostcard ? t('journalPage.backToPages') : t('journalPage.backToJournal')}>
              <ArrowLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-text-primary">{bookTitle}</h1>
              <p className="mt-0.5 truncate text-sm text-text-secondary">{showPageCanvas ? activePage?.title || t('journalPage.page') : t('journalPage.pages')}</p>
            </div>
            {loading && <Loader2 size={15} className="animate-spin text-accent" />}
            {error && <span className="truncate text-xs text-red-500">{error}</span>}
            {exportMessage && <span className="truncate text-xs text-accent">{exportMessage}</span>}
            {exportError && <div role="alert" className="flex min-w-0 items-start gap-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-400">
              <span className="select-text whitespace-pre-wrap break-all">{exportError}</span>
              <button type="button" className="shrink-0" onClick={() => setExportError('')} aria-label={t('window.close')}><X size={14} /></button>
            </div>}
          </div>
          {!standalonePostcard && (
            <Button variant="secondary" size="sm" onClick={() => setShowPageSidebar(!showPageSidebar)}>
              <LayoutGrid size={15} />
              {t('journalPage.pages')}
            </Button>
          )}
          {showPageCanvas ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => activePage && navigate(`/journal/pages/${activePage.id}/edit?setup=1`)}>
                <Palette size={15} />
                {t('journalPage.pageSetup')}
              </Button>
              {activePage && (
              <Button variant="primary" size="sm" onClick={() => navigate(`/journal/pages/${activePage.id}/edit?compose=1`)}>
                <LayoutGrid size={15} />
                {t('journalCreate.editPage')}
              </Button>
              )}
            </>
          ) : (
            bookId && (
              <Button variant="secondary" size="sm" onClick={handleCreatePage}>
                <Plus size={15} />
                {t('journalPage.page')}
              </Button>
            )
          )}
          {showPageCanvas && standalonePostcard && <Button variant="secondary" size="sm" onClick={() => void handleExportImage()} disabled={exporting || items.length === 0}>
            {exporting ? <Loader2 size={15} className="animate-spin" /> : <ImageDown size={15} />}{t('journal.exportImage')}
          </Button>}
          {showPageCanvas && !standalonePostcard && bookId && (
            <div className="relative">
              <Button variant="secondary" size="sm" onClick={() => setShowPageActions(!showPageActions)}>
                <MoreHorizontal size={15} />
              </Button>
              <AnimatePresence>
                {showPageActions && (
                  <motion.div
                    {...popoverTransition}
                    className="absolute right-0 top-10 z-50 w-52 rounded-xl border border-border-color bg-bg-primary p-1.5 shadow-xl"
                  >
                    <button type="button" onClick={() => { handleAutoArrange(); setShowPageActions(false) }} disabled={items.length === 0} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-text-primary hover:bg-bg-secondary disabled:pointer-events-none disabled:opacity-50">
                      <LayoutGrid size={14} className="text-accent" />
                      {t('journalPage.autoArrange')}
                    </button>
                    <button type="button" onClick={() => { void handleExportImage(); setShowPageActions(false) }} disabled={exporting || items.length === 0} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-text-primary hover:bg-bg-secondary disabled:pointer-events-none disabled:opacity-50">
                      {exporting ? <Loader2 size={14} className="animate-spin text-accent" /> : <ImageDown size={14} className="text-accent" />}
                      {t('journal.exportImage')}
                    </button>
                    <button type="button" onClick={() => { if (activePage) detachPage(activePage.id, oshiId); setShowPageActions(false) }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-text-primary hover:bg-bg-secondary">
                      <FileImage size={14} className="text-accent" />
                      {t('journalPage.saveAsLoose')}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
          {showPageCanvas && !standalonePostcard && bookId && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDeletePage}
                disabled={pages.length <= 1}
                title={pages.length <= 1 ? t('journalPage.needsOnePage') : t('journalPage.deleteCurrentPage')}
              >
                <Trash2 size={15} />
                {t('journalPage.delete')}
              </Button>
            </>
          )}
          {standalonePostcard && activePage && (
            <>
              <CollectMenu books={availableBooks} onCollect={(targetBookId) => collectPostcard(activePage.id, targetBookId, oshiId).then(onBack)} t={t} />
              <Button variant="secondary" size="sm" onClick={handleDeleteStandalonePostcard}>
                <Trash2 size={15} />
                {t('journalPage.delete')}
              </Button>
            </>
          )}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {showPageEditor && (
            <motion.div
              {...panelTransition}
              className="flex flex-wrap items-center gap-3 overflow-hidden border-t border-border-color px-4 py-3"
            >
              <input
                value={pageDraft.title}
                onChange={(event) => setPageDraft({ ...pageDraft, title: event.target.value })}
                className="min-w-56 rounded-lg border border-border-color bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-soft"
                placeholder={t('journalPage.pageTitle')}
                aria-label={t('journalPage.pageTitle')}
              />
              <input
                value={pageDraft.date_label}
                onChange={(event) => setPageDraft({ ...pageDraft, date_label: event.target.value })}
                className="min-w-36 rounded-lg border border-border-color bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-soft"
                placeholder={t('journalPage.dateLabel')}
                aria-label={t('journalPage.dateLabel')}
              />
              <input
                value={pageDraft.description}
                onChange={(event) => setPageDraft({ ...pageDraft, description: event.target.value })}
                className="min-w-64 flex-1 rounded-lg border border-border-color bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-soft"
                placeholder={t('journalPage.pageDescription')}
                aria-label={t('journalPage.pageDescription')}
              />
              <div className="flex flex-wrap gap-1">
                {JOURNAL_BACKGROUND_PRESETS.map((background) => (
                  <button
                    key={background.id}
                    type="button"
                    onClick={() => setPageDraft({ ...pageDraft, background: background.id })}
                    className={`rounded-lg border px-3 py-2 text-xs transition-colors ${pageDraft.background === background.id ? 'border-accent bg-accent-soft text-accent' : 'border-border-color bg-bg-primary text-text-secondary hover:border-border-hover'}`}
                  >
                    {t(background.labelKey)}
                  </button>
                ))}
              </div>
              <button type="button" onClick={handleSavePage} className="rounded-lg p-2 text-accent hover:bg-bg-tertiary" title={t('journalPage.savePage')}><Check size={16} /></button>
              <button type="button" onClick={() => setShowPageEditor(false)} className="rounded-lg p-2 text-text-muted hover:bg-bg-tertiary hover:text-text-primary" title={t('common.cancel')}><X size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex min-h-0 flex-1">
        <AnimatePresence initial={false}>
          {!standalonePostcard && showPageSidebar && (
              <PageSidebar
                pages={pages}
                activePageId={activePageId}
                itemsByPageId={previewItemsByPageId}
                stampsByPageId={stampsByPageId}
                onCreate={handleCreatePage}
                onSelect={handleOpenPage}
                t={t}
              />
          )}
        </AnimatePresence>
        <div className="relative flex min-w-0 flex-1">
          <AnimatePresence mode="wait">
            {showPageCanvas ? (
              <motion.div key="canvas" {...pageTransition} className="h-full min-w-0 flex-1">
                <JournalCanvas
                  page={activePage}
                  items={items}
                  selectedItemId={selectedItemId}
                  loading={loading}
                  zoom={zoom}
                  stamp={activePage ? stampsByPageId[activePage.id] : null}
                  onZoomChange={setZoom}
                  onSelectItem={(item) => {
                    setSelectedItemId(item?.id || null)
                    if (!item) {
                      setPopoverItemId(null)
                      setPopoverAnchor(null)
                    }
                  }}
                  onOpenItemPopover={(item, anchor) => {
                    setSelectedItemId(item.id)
                    setPopoverItemId(item.id)
                    setPopoverAnchor(anchor)
                  }}
                  onCommitLayout={handleCommitLayout}
                />
              </motion.div>
            ) : (
              <PageGallery
                key="gallery"
                pages={pages}
                loading={loading}
                itemsByPageId={previewItemsByPageId}
                stampsByPageId={stampsByPageId}
                transition={pageTransition}
                onCreate={handleCreatePage}
                onSelect={handleOpenPage}
                t={t}
              />
            )}
          </AnimatePresence>
          <AnimatePresence>
            {selectedItem && popoverItemId === selectedItem.id && (
              <JournalStickerPopover
                key={selectedItem.id}
                oshiId={oshiId}
                selectedItem={selectedItem}
                anchor={popoverAnchor}
                items={items}
                onUpdateLayout={handleInspectorLayout}
                onUpdateStyle={updateItemStyle}
                onRemove={handleRemove}
                onToggleFavorite={handleToggleFavorite}
                onUpdateNote={handleUpdateNote}
                onClose={() => {
                  setPopoverItemId(null)
                  setPopoverAnchor(null)
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function CollectMenu({ books, onCollect, t }: { books: JournalBook[]; onCollect: (bookId: string) => void; t: Translate }) {
  const [open, setOpen] = useState(false)
  const popoverTransition = usePopoverTransition()
  return (
    <div className="relative">
      <Button variant="secondary" size="sm" onClick={() => setOpen(!open)} disabled={books.length === 0}>
        <BookOpen size={15} />
        {t('journalPage.collect')}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            {...popoverTransition}
            className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-border-color bg-bg-primary p-1.5 shadow-xl"
          >
            {books.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => onCollect(book.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-text-primary hover:bg-bg-secondary"
              >
                <BookOpen size={14} className="text-accent" />
                <span className="min-w-0 flex-1 truncate">{book.title}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function PageGallery({
  pages,
  loading,
  itemsByPageId,
  stampsByPageId,
  transition,
  onCreate,
  onSelect,
  t,
}: {
  pages: JournalPage[]
  loading: boolean
  itemsByPageId: Record<string, JournalItemWithNote[]>
  stampsByPageId: Record<string, Stamp | null>
  transition: ReturnType<typeof usePageTransition>
  onCreate: () => void
  onSelect: (pageId: string) => void
  t: Translate
}) {
  return (
    <motion.div {...transition} className={`${PAGE_CONTENT_CLASS} h-full min-w-0 flex-1 bg-bg-primary`}>
      <div className={PAGE_WIDE_FRAME_CLASS}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-text-primary">{t('journalPage.pages')}</h3>
            <p className="mt-1 text-sm text-text-secondary">{t('journalPage.pagesDescription')}</p>
          </div>
          <Button variant="primary" size="md" onClick={onCreate}>
            <Plus size={16} />
            {t('journalPage.page')}
          </Button>
        </div>
        {loading && pages.length === 0 ? (
          <Loader2 size={24} className="mx-auto mt-20 animate-spin text-accent" />
        ) : (
          <div className="adaptive-journal-grid">
            {pages.map((page) => (
              <PagePreviewCard key={page.id} page={page} items={itemsByPageId[page.id] || []} stamp={stampsByPageId[page.id]} active={false} onSelect={() => onSelect(page.id)} t={t} />
            ))}
            <button
              type="button"
              onClick={onCreate}
              className="flex aspect-[1.4] flex-col items-center justify-center rounded-2xl border border-dashed border-border-color bg-bg-secondary/20 text-accent transition-colors hover:border-border-hover hover:bg-bg-secondary/40"
            >
              <Plus size={24} />
              <span className="mt-3 text-sm font-semibold">{t('journalPage.newPage')}</span>
            </button>
          </div>
        )}
      </div>
    </motion.div>
  )
}

function PageSidebar({
  pages,
  activePageId,
  itemsByPageId,
  stampsByPageId,
  onCreate,
  onSelect,
  t,
}: {
  pages: JournalPage[]
  activePageId: string | null
  itemsByPageId: Record<string, JournalItemWithNote[]>
  stampsByPageId: Record<string, Stamp | null>
  onCreate: () => void
  onSelect: (pageId: string) => void
  t: Translate
}) {
  const pageTransition = usePageTransition()
  return (
    <motion.aside {...pageTransition} className="hidden w-72 shrink-0 overflow-y-auto border-r border-border-color bg-bg-secondary/10 p-3 md:block">
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <div>
          <h3 className="text-sm font-bold text-text-primary">{t('journalPage.pages')}</h3>
          <p className="text-xs text-text-muted">{t('journalPage.totalPages', { count: pages.length })}</p>
        </div>
        <button type="button" onClick={onCreate} className="rounded-lg p-2 text-accent hover:bg-bg-tertiary" title={t('journalPage.newPage')}>
          <Plus size={16} />
        </button>
      </div>
      <div className="space-y-3">
        {pages.map((page) => (
          <PagePreviewCard
            key={page.id}
            page={page}
            items={itemsByPageId[page.id] || []}
            stamp={stampsByPageId[page.id]}
            active={page.id === activePageId}
            compact
            onSelect={() => onSelect(page.id)}
            t={t}
          />
        ))}
      </div>
    </motion.aside>
  )
}

function PagePreviewCard({
  page,
  items,
  stamp,
  active,
  compact = false,
  onSelect,
  t,
}: {
  page: JournalPage
  items: JournalItemWithNote[]
  stamp?: Stamp | null
  active: boolean
  compact?: boolean
  onSelect: () => void
  t: Translate
}) {
  const visibleItems = items.filter(item => !item.staged)
  const canvasSize = getJournalCanvasSize(visibleItems, page.orientation || 'portrait')
  const pageAspect = page.orientation === 'landscape' ? '1.4 / 1' : '1 / 1.4'
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-2xl border bg-bg-card p-3 text-left shadow-sm transition-colors ${
        active ? 'border-accent ring-2 ring-accent-soft/30' : 'border-border-color hover:border-border-hover'
      }`}
    >
      <div className="relative overflow-hidden rounded-xl border border-border-color" style={{ aspectRatio: pageAspect, ...getPageBackground(page.background || 'paper') }}>
        {visibleItems.map((item) => (
          <PagePreviewItem
            key={item.id}
            item={item}
            compact={compact}
            canvasSize={canvasSize}
            t={t}
          />
        ))}
        <StampOverlay stamp={stamp || null} />
        <span className="absolute bottom-3 right-3 z-30 rounded-full bg-bg-card/90 px-2 py-0.5 text-xs font-semibold text-accent">
          {page.page_index + 1}
        </span>
      </div>
      <p className="mt-3 truncate text-sm font-semibold text-text-primary">{page.title || t('journalPage.pageNumber', { number: page.page_index + 1 })}</p>
      {!compact && <p className="mt-1 line-clamp-1 text-xs text-text-muted">{page.description || page.date_label || t('common.noDescription')}</p>}
    </button>
  )
}

function PagePreviewItem({
  item,
  compact,
  canvasSize,
  t,
}: {
  item: JournalItemWithNote
  compact: boolean
  canvasSize: { width: number; height: number }
  t: Translate
}) {
  const [imageSrc, setImageSrc] = useState('')
  const [imageLoaded, setImageLoaded] = useState(false)
  const isIllustration = item.item_type === 'illustration'

  useEffect(() => {
    if (!isIllustration) {
      setImageSrc('')
      return
    }
    let alive = true
    let currentUrl = ''
    setImageLoaded(false)
    resolveMediaUrlWithFallback(item.illustration?.thumbnail_path, item.illustration?.original_path)
      .then((url) => {
        currentUrl = url
        if (alive) setImageSrc(url)
        else releaseMediaUrl(url)
      })
      .catch(() => {
        if (alive) setImageSrc('')
      })
    return () => {
      alive = false
      releaseMediaUrl(currentUrl)
    }
  }, [isIllustration, item.illustration?.original_path, item.illustration?.thumbnail_path])

  const positionStyle: CSSProperties = {
    left: `${(item.x / canvasSize.width) * 100}%`,
    top: `${(item.y / canvasSize.height) * 100}%`,
    width: `${(item.width / canvasSize.width) * 100}%`,
    height: `${(item.height / canvasSize.height) * 100}%`,
    transform: `rotate(${item.rotation}deg) translateZ(0)`,
  }

  if (item.item_type === 'note') {
    const noteStyle = getJournalNoteCardStyle(item, t('common.untitled'), t('common.noContent'))
      || getNoteCardStyleFromPayload(null, item.note, t('common.untitled'), t('common.noContent'))
    return (
      <span
        className="absolute overflow-hidden"
        style={{
          ...positionStyle,
          borderRadius: noteStyle.radius,
          backgroundColor: noteStyle.backgroundColor,
          color: noteStyle.textColor,
          fontFamily: getFontFamily(noteStyle.fontFamily),
          fontWeight: noteStyle.fontWeight,
          lineHeight: noteStyle.lineHeight,
          border: '1px solid color-mix(in srgb, var(--color-accent) 18%, transparent)',
        }}
      >
        <span className="flex h-full w-full flex-col overflow-hidden" style={{ padding: compact ? 4 : 8, fontSize: compact ? 5 : 8 }}>
          {noteStyle.titleVisible && <span className="shrink-0 truncate font-semibold">{noteStyle.titleText}</span>}
          <span className="mt-1 min-h-0 overflow-hidden whitespace-pre-wrap break-words opacity-85 line-clamp-4">{noteStyle.bodyText}</span>
        </span>
      </span>
    )
  }

  if (isIllustration) {
    const imageStyle = getJournalImageItemStyle(item) || getImageItemStyleFromPayload(null)
    const imagePadding = getImagePadding(imageStyle)
    const bottomPadding = getImageBottomPadding(imageStyle)
    return (
      <span
        className="absolute overflow-hidden"
        style={{
          ...positionStyle,
          ...getImageFrameStyle(imageStyle),
        }}
      >
        <span
          className="block h-full w-full overflow-hidden"
          style={{ padding: `${imagePadding}px ${imagePadding}px ${bottomPadding}px`, borderRadius: imageStyle.radius }}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={item.illustration?.title || ''}
              className={`block h-full w-full transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
              style={{ objectFit: imageStyle.fit, borderRadius: imageStyle.radius }}
              draggable={false}
              decoding="async"
              ref={(el) => {
                if (el?.complete && el.naturalWidth > 0) setImageLoaded(true)
              }}
              onLoad={() => setImageLoaded(true)}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-bg-tertiary text-text-muted">
              <ImageIcon size={compact ? 12 : 16} />
            </span>
          )}
        </span>
      </span>
    )
  }

  const pass = readTicket(item.style_payload)
  if (pass) {
    const tone = ticketInks[pass.style.tone]
    return <span className="absolute rounded-sm shadow-sm" style={{ ...positionStyle, background: `linear-gradient(90deg,${tone.paper} 81%,${tone.stub} 81%)` }}>
      <span className="absolute inset-y-[12%] left-[7%] right-[26%] opacity-40" style={{ background: `repeating-linear-gradient(${tone.ink} 0 8%,transparent 8% 23%)` }} />
    </span>
  }
  const block = readBlock(item.style_payload)
  if (block) return <span className="absolute grid place-items-center" style={{ ...positionStyle, containerType: 'size' }}>
    <span className="max-w-full truncate font-bold text-[#a55d79]" style={{ fontSize: 'min(12cqw,65cqh)' }}>
      {block.kind === 'heading' ? block.title ?? block.autoTitle ?? '今週の推し活' : '♡'}
    </span>
  </span>

  return (
    <span
      className={`absolute overflow-hidden rounded-md ${item.item_type === 'tape' ? 'shadow-none' : 'border shadow-sm'}`}
      style={{
        ...positionStyle,
        backgroundColor: item.item_type === 'tape' ? item.color || '#d9c4ff' : getPreviewStickerBackground(item.color),
        borderColor: 'color-mix(in srgb, var(--color-accent) 24%, transparent)',
      }}
    >
      {item.item_type === 'tape' ? (
        <span className="block h-full w-full opacity-75 [background-image:linear-gradient(90deg,rgba(255,255,255,0.22),transparent_35%,rgba(0,0,0,0.06)),radial-gradient(circle_at_20%_50%,rgba(255,255,255,0.55)_0_1px,transparent_1.5px)] [background-size:auto,12px_10px]" />
      ) : (
        <span className="flex h-full flex-col gap-1 p-1.5">
          <span className="h-1.5 w-2/3 rounded-full bg-text-primary/35" />
          <span className="h-1 w-full rounded-full bg-text-secondary/25" />
          <span className="h-1 w-4/5 rounded-full bg-text-secondary/20" />
        </span>
      )}
    </span>
  )
}

function getPreviewStickerBackground(color: string | null): string {
  const paletteIndex = ['#fff1f5', '#eef6ff', '#fff7d6', '#f3f0ff', '#edf7ed'].indexOf(color || '#fff1f5')
  return paletteIndex >= 0 ? `var(--journal-sticker-${paletteIndex + 1})` : color || 'var(--journal-sticker-1)'
}
