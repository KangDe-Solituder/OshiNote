import { bindHeading, createBlock, currentWeekLabel, hasReportContent, readBlock, reportId, reportTemplateId } from '../../../features/journal/ticketReport'
import { stageReflections } from '../../../features/journal/journalReflections'
import { readNoteParts } from '../../../features/notes/noteParts'
import { JournalReflectionPicker } from './JournalReflectionPicker'
import { createTicket, patchTicket, readTicket } from '../../../features/journal/tickets'
import { captureJournalLayout, readReusableLayout } from '../../../features/journal/journalReusableLayouts'
import { createResourceTemplate, fetchResourceTemplates } from '../../../features/templates/templateService'
import { createCompositionDraft } from '../../../features/journal/journalDraftAdapters'
import { useJournalHistory } from '../../../features/journal/useJournalHistory'
import { useJournalDraftProtection } from '../../../features/journal/useJournalDraftProtection'
import { reorderDraftLayer, type LayerAction } from '../../../features/journal/journalEditing'
import { ArrowLeft, ImageIcon, Loader2, Sparkles, Undo2, Redo2, Settings2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { MediaImage } from '../../ui/MediaImage'
import { PAGE_HEADER_CLASS } from '../../layout/pageShell'
import { useMotionTiming, usePageTransition } from '../../features/themes/uiMotion'
import { useI18n } from '../../../i18n/useI18n'
import type { Illustration, JournalPage, JournalDraftItem, JournalImage, JournalPageOrientation, Note, Oshi, Stamp, StampInput } from '../../../types'
import { fetchAllOshis } from '../../../features/oshis/oshiService'
import { fetchNotesByOshi } from '../../../features/notes/noteService'
import { fetchIllustrationById, fetchIllustrations } from '../../../features/illustrations/illustrationService'
import { createJournalPageFromDraft, fetchRecentJournalPages, fetchJournalItems } from '../../../features/journal/journalService'
import type { WeeklyRecapHandoff } from '../../../features/journal/weeklyRecap'
import { storeJournalImage, validateJournalImageFile } from '../../../features/journal/journalImageService'
import { fetchJournalImages } from '../../../features/journal/journalImageService'
import { getJournalPageSize } from '../../../features/journal/journalLayout'
import { getJournalMaterialDefinition, getMaterialSnapshot, type JournalStickerGroup } from '../../../features/journal/journalMaterials'
import { createImageStylePayload, createNoteCardStylePayload, parseStylePayload } from '../../../features/journal/journalItemStyles'
import { getDefaultIllustrationItemSize } from '../../../features/journal/journalItemSizing'
import {
  registerJournalTemplate,
  type JournalPageTemplateDefinition,
  applyJournalPageTemplate,
  getAvailableTemplateSlot,
  getJournalPageTemplateDefinition,
  placeDraftItemInTemplateSlot,
} from '../../../features/journal/journalPageTemplates'
import { JournalMaterialTile } from './JournalMaterialTile'
import { JournalDraftCanvas, type DragPayload } from './JournalDraftCanvas'
import { JournalSetupStep } from './JournalSetupStep'
import { JournalStepRail } from './JournalStepRail'
import { JournalEdgeDrawer } from './JournalEdgeDrawer'
import {
  JournalImagesDrawer,
  JournalMaterialsDrawer,
  JournalNotesDrawer,
  JournalReviewDrawer,
  JournalStampDrawer,
} from './JournalResourceDrawers'
import type {
  JournalCreationFlowDraft,
  JournalCreationStepId,
  JournalDrawerDock,
  JournalImageFilter,
  JournalMaterialFilter,
  JournalNoteFilter,
} from './journalCreationTypes'
import { readLocalStorage, writeLocalStorage } from '../../../utils/safeLocalStorage'
import { JournalRegionsDrawer } from './JournalRegionsDrawer'
import { createRegionItem, noteRegionEntry, readRegion, regionAtPoint, writeRegion, type RegionEntry } from '../../../features/journal/journalRegions'
import { materializeRegions, arrangeRegionItems, collectRegionEntry, memberOf, paperEntry, regionForItem, updateRegionItems, removeRegionAware, finalizeStrips, detachRegionItem } from '../../../features/journal/journalRegionItems'
import { isItemLocked } from '../../../features/journal/journalEditing'

type DragGhost = { payload: DragPayload; x: number; y: number } | null

const STEPS: { id: JournalCreationStepId; labelKey: string }[] = [
  { id: 'setup', labelKey: 'journalCreate.step.setup' },
  { id: 'notes', labelKey: 'journalCreate.step.notes' },
  { id: 'images', labelKey: 'journalCreate.step.images' },
  { id: 'materials', labelKey: 'journalCreate.step.decorations' },
  { id: 'regions', labelKey: 'journalCreate.step.regions' },
  { id: 'stamp', labelKey: 'journalCreate.step.stamp' },
  { id: 'review', labelKey: 'journalCreate.step.review' },
]

const DRAWER_DOCK_STORAGE_KEY = 'oshinote.journalCreate.drawerDock'

interface JournalCreationFlowProps {
  mode?: 'create' | 'edit'
  initialStep?: 'setup' | 'draft'
  initialDraft?: JournalCreationFlowDraft
  onSaveDraft?: (draft: JournalCreationFlowDraft) => Promise<void>
  onCancelEdit?: () => void
}

export function JournalCreationFlow({ mode = 'create', initialStep = 'draft', initialDraft, onSaveDraft, onCancelEdit }: JournalCreationFlowProps = {}) {
  const { t } = useI18n()
  const timing = useMotionTiming()
  const pageTransition = usePageTransition()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { pageId } = useParams()
  const editMode = mode === 'edit'
  const targetBookId = editMode ? null : searchParams.get('bookId')
  const queryOshiId = editMode ? '' : searchParams.get('oshiId') || ''
  const queryTemplate = editMode ? null : getJournalPageTemplateDefinition(searchParams.get('templateId'))
  const drawerHoverCloseTimerRef = useRef<number | null>(null)
  const initialIllustrationIdsRef = useRef(
    Array.from(new Set((initialDraft?.items || [])
      .filter((item) => item.itemType === 'illustration' && item.sourceId)
      .map((item) => item.sourceId!)))
  )
  // Keep the handoff scoped to this navigation, even if React retries the first render.
  const handoff: WeeklyRecapHandoff | undefined = useLocation().state?.handoff
  const weeklyHandoff = !editMode && handoff?.oshiId === queryOshiId ? handoff : null
  const [stepIndex, setStepIndex] = useState((editMode && initialStep !== 'setup') || weeklyHandoff?.tickets ? 1 : 0)
  const step = STEPS[stepIndex]
  const [oshis, setOshis] = useState<Oshi[]>([])
  const [pickingNote, setPickingNote] = useState<Note | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [illustrations, setIllustrations] = useState<Illustration[]>([])
  const [journalImages, setJournalImages] = useState<JournalImage[]>([])
  const [importingImages, setImportingImages] = useState(false)
  const editor = useJournalHistory(() => ({
    oshiId: initialDraft?.oshiId || queryOshiId || weeklyHandoff?.oshiId || '',
    title: initialDraft?.title || weeklyHandoff?.title || (reportId.test(queryTemplate?.id || '') ? '今週の推し活' : ''),
    dateLabel: initialDraft?.dateLabel ?? weeklyHandoff?.dateLabel ?? (reportId.test(queryTemplate?.id || '') ? currentWeekLabel() : String(new Date().getFullYear())),
    description: initialDraft?.description || '',
    templateId: queryTemplate?.id || reportTemplateId(initialDraft?.items || weeklyHandoff?.items || []),
    background: initialDraft?.background || weeklyHandoff?.background || queryTemplate?.background || 'sakura',
    orientation: initialDraft?.orientation || weeklyHandoff?.orientation || queryTemplate?.preferredOrientation || 'landscape',
    items: materializeRegions(queryTemplate ? applyJournalPageTemplate(queryTemplate.id, initialDraft?.items || weeklyHandoff?.items || []).items : initialDraft?.items || weeklyHandoff?.items || []),
    stamp: initialDraft?.stamp ? stampToInput(initialDraft.stamp) : null,
  }))
  const { document: editorDocument, change: changeDocument, setItems, setStampDraft, setSelectedOshiId, setTitle, setDateLabel, setDescription, setBackground, undo, redo } = editor
  const { oshiId: selectedOshiId, title, dateLabel, description, templateId: selectedTemplateId, background, orientation, items: rawItems, stamp: stampDraft } = editorDocument
  const items = useMemo(() => bindHeading(rawItems, title, dateLabel, oshis.find(oshi => oshi.id === selectedOshiId)?.name || ''),
    [rawItems, title, dateLabel, oshis, selectedOshiId])
  const protection = useJournalDraftProtection('oshinote.journalDraft.' + (pageId || ('new.' + (targetBookId || queryOshiId || 'standalone'))), editorDocument)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [stampPlacementDraft, setStampPlacementDraft] = useState<StampInput | null>(null)
  const [zoom, setZoom] = useState(0.72)
  const [drawerDock, setDrawerDock] = useState<JournalDrawerDock>(() => readStoredDrawerDock())
  const [drawerPinned, setDrawerPinned] = useState(false)
  const [drawerHovered, setDrawerHovered] = useState(false)
  const [narrowViewport, setNarrowViewport] = useState(false)
  const [noteQuery, setNoteQuery] = useState('')
  const [noteFilter, setNoteFilter] = useState<JournalNoteFilter>('all')
  const [notePage, setNotePage] = useState(1)
  const [imageQuery, setImageQuery] = useState('')
  const [imageFilter, setImageFilter] = useState<JournalImageFilter>('all')
  const [imagePage, setImagePage] = useState(1)
  const [materialKind, setMaterialKind] = useState<JournalMaterialFilter>('all')
  const [materialGroup, setMaterialGroup] = useState<'all' | JournalStickerGroup>('all')
  const [materialPage, setMaterialPage] = useState(1)
  const [loadingResources, setLoadingResources] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null | undefined>(undefined)
  const [dragGhost, setDragGhost] = useState<DragGhost>(null)
  const [availableTemplateIds, setAvailableTemplateIds] = useState<string[]>([])
  const [reusableLayouts, setReusableLayouts] = useState<JournalPageTemplateDefinition[]>([])
  const [recentPages, setRecentPages] = useState<JournalPage[]>([])
  const [templateName, setTemplateName] = useState<string | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateNotice, setTemplateNotice] = useState(false)
  const [loadingLayout, setLoadingLayout] = useState(false)

  useEffect(() => {
    let alive = true
    fetchResourceTemplates('journal_page').then(rows => {
      if (!alive) return
      setAvailableTemplateIds(rows.map(row => row.id))
      const layouts = rows.filter(row => row.source === 'user').map(row => readReusableLayout(row)).filter((layout): layout is JournalPageTemplateDefinition => !!layout)
      setReusableLayouts(layouts)
      const requested = searchParams.get('templateId')
      if (!editMode && requested && layouts.some(layout => layout.id === requested)) {
        const application = applyJournalPageTemplate(requested, [])
        changeDocument(current => current.templateId || current.items.length ? current : { ...current, templateId: requested, background: application.background || current.background, orientation: application.orientation || current.orientation, items: materializeRegions(application.items) })
      }
    }).catch(() => {})
    return () => { alive = false }
  }, [editMode, searchParams, changeDocument])
  useEffect(() => {
    let alive = true
    setRecentPages([])
    if (selectedOshiId) fetchRecentJournalPages(selectedOshiId).then(rows => { if (alive) setRecentPages(rows) }).catch(() => {})
    return () => { alive = false }
  }, [selectedOshiId])
  useEffect(() => { if (!templateNotice) return; const timer = window.setTimeout(() => setTemplateNotice(false), 3500); return () => window.clearTimeout(timer) }, [templateNotice])

  async function reusePage(id: string) {
    const page = recentPages.find(row => row.id === id)
    if (!page) return
    setLoadingLayout(true)
    try {
      const sourceItems = await fetchJournalItems(id, true)
      const layout = captureJournalLayout(createCompositionDraft(page, sourceItems, null), 'page-layout-' + id, page.title)
      registerJournalTemplate(layout)
      setReusableLayouts(current => [...current.filter(entry => entry.id !== layout.id), layout])
      requestTemplateChange(layout.id)
    } catch (err) { setError(String(err)) } finally { setLoadingLayout(false) }
  }
  async function saveTemplate() {
    if (!templateName?.trim()) return
    setSavingTemplate(true)
    try {
      const layout = captureJournalLayout(editorDocument, 'new', templateName.trim())
      const resource = await createResourceTemplate({ type: 'journal_page', name: templateName.trim(), payload: JSON.stringify({ version: 1, layout }) })
      const registered = readReusableLayout(resource)
      if (registered) setReusableLayouts(current => [registered, ...current])
      setTemplateName(null); setTemplateNotice(true)
    } catch (err) { setError(String(err)) } finally { setSavingTemplate(false) }
  }

  useEffect(() => {
    let alive = true
    fetchAllOshis()
      .then((rows) => {
        if (!alive) return
        setOshis(rows)
        if (!selectedOshiId && rows[0]) setSelectedOshiId(rows[0].id)
      })
      .catch(() => { if (alive) setOshis([]) })
    return () => { alive = false }
  }, [selectedOshiId, setSelectedOshiId])

  useEffect(() => {
    let alive = true
    if (!selectedOshiId) {
      setNotes([])
      setIllustrations([])
      if (!editMode) {
        setItems((current) => current.filter((item) => item.itemType === 'material'))
        setSelectedItemId(null)
      }
      return
    }
    setLoadingResources(true)
    Promise.all([
      fetchNotesByOshi(selectedOshiId, { page: 1, pageSize: 200, archiveFilter: 'all' }).then(async first => {
        const pages = Math.ceil(first.total / 200)
        const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchNotesByOshi(selectedOshiId, { page: i + 2, pageSize: 200, archiveFilter: 'all' })))
        return { ...first, notes: [...first.notes, ...rest.flatMap(page => page.notes)] }
      }),
      fetchIllustrations({ oshiId: selectedOshiId, includeArchived: true, sort: 'newest' }),
      Promise.all(initialIllustrationIdsRef.current.map((id) => fetchIllustrationById(id).catch(() => null))),
      fetchJournalImages(selectedOshiId, pageId).catch(() => [] as JournalImage[]),
    ])
      .then(([noteResult, illustrationRows, referencedIllustrations, journalImageRows]) => {
        if (!alive) return
        const mergedIllustrations = new Map(illustrationRows.map((illustration) => [illustration.id, illustration]))
        for (const illustration of referencedIllustrations) {
          if (illustration) mergedIllustrations.set(illustration.id, illustration)
        }
        setNotes(noteResult.notes)
        setIllustrations(Array.from(mergedIllustrations.values()))
        setJournalImages(journalImageRows)

      })
      .catch(() => {
        if (alive) {
          setNotes([])
          setIllustrations([])
        }
      })
      .finally(() => { if (alive) setLoadingResources(false) })
    return () => { alive = false }
  }, [editMode, selectedOshiId, setItems, pageId])

  useEffect(() => { setNotePage(1) }, [noteQuery, noteFilter])
  useEffect(() => { setImagePage(1) }, [imageQuery, imageFilter])
  useEffect(() => { setMaterialPage(1) }, [materialKind, materialGroup])
  useEffect(() => { setMaterialGroup('all') }, [materialKind])
  useEffect(() => { writeLocalStorage(DRAWER_DOCK_STORAGE_KEY, drawerDock) }, [drawerDock])
  useEffect(() => {
    function syncViewport() { setNarrowViewport(window.innerWidth < 768) }
    syncViewport()
    window.addEventListener('resize', syncViewport)
    return () => window.removeEventListener('resize', syncViewport)
  }, [])
  useEffect(() => () => {
    if (drawerHoverCloseTimerRef.current !== null) window.clearTimeout(drawerHoverCloseTimerRef.current)
  }, [])

  const notesById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes])
  const illustrationsById = useMemo(() => new Map(illustrations.map((illustration) => [illustration.id, illustration])), [illustrations])
  const journalImagesById = useMemo(() => new Map(journalImages.map((image) => [image.id, image])), [journalImages])
  const selectableIllustrations = useMemo(() => illustrations.filter((illustration) => !illustration.archived), [illustrations])
  const placedNoteIds = useMemo(() => new Set(items.filter((item) => item.itemType === 'note').map((item) => item.sourceId || '')), [items])
  const placedIllustrationIds = useMemo(() => new Set(items.filter((item) => item.itemType === 'illustration').map((item) => item.sourceId || '')), [items])
  const placedJournalImageIds = useMemo(() => new Set(items.filter((item) => item.itemType === 'image').map((item) => item.sourceId || '')), [items])
  const canSubmit = Boolean(selectedOshiId) && !creating
  const drawerOpen = drawerPinned || drawerHovered
  const effectiveDrawerDock: JournalDrawerDock = narrowViewport ? 'bottom' : drawerDock

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (creating) return
      if (!(event.ctrlKey || event.metaKey)) return
      if (window.document.querySelector('[role="dialog"]')) return
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      if (event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo() }
      if (event.key.toLowerCase() === 'y') { event.preventDefault(); redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, creating])

  function setDrawerHoverOpen(value: boolean) {
    if (drawerHoverCloseTimerRef.current !== null) {
      window.clearTimeout(drawerHoverCloseTimerRef.current)
      drawerHoverCloseTimerRef.current = null
    }
    if (value) {
      setDrawerHovered(true)
      return
    }
    drawerHoverCloseTimerRef.current = window.setTimeout(() => {
      setDrawerHovered(false)
      drawerHoverCloseTimerRef.current = null
    }, 220)
  }


  function changeOshi(id: string) {
    if (id === selectedOshiId) return
    const isPersonal = (item: JournalDraftItem) => item.itemType !== 'material'
      || !!readTicket(item.stylePayload) && !parseStylePayload(item.stylePayload).weeklyPass
      || typeof parseStylePayload(item.stylePayload).reflectionIndex === 'number'
    if (items.some(item => isPersonal(item) || hasReportContent(item) || readRegion(item.stylePayload)?.entries.length)
      && !window.confirm(t('journalEdit.changeOshi'))) return
    changeDocument(current => ({
      ...current,
      oshiId: id,
      items: current.items.filter(item => !isPersonal(item)).map(item => {
        const style = parseStylePayload(item.stylePayload)
        const block = readBlock(item.stylePayload)
        if (block) return { ...item, stylePayload: JSON.stringify({ ...style, weeklyBlock: { kind: block.kind, template: block.template } }) }
        if (style.weeklyPass && readTicket(item.stylePayload)) {
          const cleared = patchTicket(item, { date: '', platform: '', image: '' })
          return { ...item, stylePayload: JSON.stringify({ ...parseStylePayload(cleared.stylePayload), noteCard: {} }) }
        }
        const region = readRegion(item.stylePayload)
        return region ? writeRegion(item, { ...region, entries: [] }) : item
      }),
    }))
  }

  function requestTemplateChange(templateId: string | null) {
    if (templateId === selectedTemplateId) return
    if (reportId.test(templateId || '') && reportId.test(selectedTemplateId || '')) {
      applyTemplate(templateId)
      return
    }
    const hasUserContent = items.some((item) => !item.templateGenerated || hasReportContent(item)) || Boolean(stampDraft)
    if (hasUserContent) {
      setPendingTemplateId(templateId)
      return
    }
    applyTemplate(templateId)
  }

  function applyTemplate(templateId: string | null) {
    const application = applyJournalPageTemplate(templateId, items)
    let arranged = materializeRegions(application.items)
    for (const item of arranged.filter(row => readRegion(row.stylePayload))) arranged = arrangeRegionItems(arranged, item.draftId)
    const startingReport = reportId.test(templateId || '') && !reportId.test(selectedTemplateId || '')
    const keepPaper = !startingReport && reportId.test(templateId || '')
    changeDocument(current => ({ ...current,
      title: startingReport && !current.title.trim() ? '今週の推し活' : current.title,
      dateLabel: startingReport && current.dateLabel === String(new Date().getFullYear()) ? currentWeekLabel() : current.dateLabel,
      templateId: application.templateId, templateSnapshot: getJournalPageTemplateDefinition(application.templateId), background: keepPaper ? current.background : application.background || current.background, orientation: application.orientation || current.orientation, items: arranged }))
    setSelectedItemId(null)
  }

  function handleOrientationChange(nextOrientation: JournalPageOrientation) {
    if (nextOrientation === orientation) return
    changeDocument(current => ({ ...current, orientation: nextOrientation }))
    setSelectedItemId(null)
  }

  function startPointerResourceDrag(payload: DragPayload, event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    const reserve = event.shiftKey
    const startX = event.clientX
    const startY = event.clientY
    setDragGhost({ payload, x: event.clientX, y: event.clientY })

    function handlePointerMove(nextEvent: globalThis.PointerEvent) {
      setDragGhost({ payload, x: nextEvent.clientX, y: nextEvent.clientY })
    }

    function handlePointerUp(nextEvent: globalThis.PointerEvent) {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
      setDragGhost(null)
      const distance = Math.abs(nextEvent.clientX - startX) + Math.abs(nextEvent.clientY - startY)
      const overBoard = Boolean(document.elementFromPoint(nextEvent.clientX, nextEvent.clientY)?.closest('[data-journal-workboard="true"]'))
      const pageElement = document.querySelector<HTMLElement>('[data-journal-draft-page="true"]')
      const rect = pageElement?.getBoundingClientRect()
      const overPage = rect
        ? nextEvent.clientX >= rect.left && nextEvent.clientX <= rect.right && nextEvent.clientY >= rect.top && nextEvent.clientY <= rect.bottom
        : false

      // Dragging a staged chip out of the work board
      if (payload.kind === 'staged') {
        if (overBoard) return
        if (overPage && rect) {
          const x = Math.min(Math.max(nextEvent.clientX, rect.left), rect.right)
          const y = Math.min(Math.max(nextEvent.clientY, rect.top), rect.bottom)
          addDraftItem(payload, { x: (x - rect.left) / zoom, y: (y - rect.top) / zoom })
        } else if (distance < 8) {
          addDraftItem(payload)
        }
        return
      }

      // Click places directly; Shift-click or a drop on the board reserves the resource.
      if (overBoard || (reserve && distance < 8)) {
        stageDraftItem(payload)
        return
      }
      if (distance < 8) { addDraftItem(payload); return }
      if (!overPage || !pageElement || !rect) return
      const x = Math.min(Math.max(nextEvent.clientX, rect.left), rect.right)
      const y = Math.min(Math.max(nextEvent.clientY, rect.top), rect.bottom)
      addDraftItem(payload, { x: (x - rect.left) / zoom, y: (y - rect.top) / zoom })
    }

    function handlePointerCancel() {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
      setDragGhost(null)
    }
    window.addEventListener('pointercancel', handlePointerCancel, { once: true })
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp, { once: true })
  }

  function updateItem(itemId: string, change: Partial<Pick<JournalDraftItem, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'zIndex' | 'stylePayload'>>) {
    const source = items.find(item => item.draftId === itemId)
    if (!source) return
    const next = { ...source, ...change, templateGenerated: false }
    const moved = source.x !== next.x || source.y !== next.y
    if (moved && !isItemLocked(source) && !readRegion(source.stylePayload)) {
      const target = regionForItem(items, next), entry = resourceEntry({ kind: 'staged', id: itemId })
      if (target && entry && memberOf(source) !== readRegion(target.stylePayload)?.id) {
        setItems(current => collectRegionEntry(current, target.draftId, entry, itemId))
        return
      }
    }
    changeDocument(current => ({ ...current, items: updateRegionItems(current.items, next) }), change.stylePayload !== undefined ? 'style:' + itemId : undefined)
  }

  function updateMany(changes: JournalDraftItem[]) {
    setItems(current => {
      let result = current
      for (const next of changes) {
        const parentChanged = changes.some(zone => readRegion(zone.stylePayload)?.id === memberOf(next) && memberOf(next))
        if (!parentChanged) result = updateRegionItems(result, next)
      }
      return result
    })
  }

  function resourceEntry(payload: DragPayload): RegionEntry | null {
    if (payload.kind === 'staged') {
      const item = items.find(entry => entry.draftId === payload.id)
      if (!item || isItemLocked(item) || readBlock(item.stylePayload) || readTicket(item.stylePayload)) return null
      const paper = paperEntry(item)
      if (paper) return paper
      if (!item.sourceId) return null
      const entry = resourceEntry({ kind: item.itemType === 'image' ? 'journal-image' : item.itemType as 'note' | 'illustration', id: item.sourceId })
      const card = parseStylePayload(item.stylePayload).noteCard as { titleText?: unknown; bodyText?: unknown } | undefined
      return entry && card ? { ...entry, title: typeof card.titleText === 'string' ? card.titleText : entry.title, text: typeof card.bodyText === 'string' ? card.bodyText : entry.text } : entry
    }
    if (payload.kind === 'material' && getJournalMaterialDefinition(payload.id)?.kind === 'paper') return { id: createDraftId(), kind: 'note', title: '', text: '', date: '' }
    if (payload.kind === 'note') { const note = notesById.get(payload.id); return note ? noteRegionEntry(note) : null }
    if (payload.kind === 'illustration') { const image = illustrationsById.get(payload.id); return image ? { id: image.id, kind: 'image', title: image.title, text: '', date: image.date || image.created_at, path: image.original_path } : null }
    if (payload.kind === 'journal-image') { const image = journalImagesById.get(payload.id); return image ? { id: image.id, kind: 'image', title: image.original_filename, text: '', date: image.created_at, path: image.file_path } : null }
    return null
  }

  function collectResource(payload: DragPayload, point: { x: number; y: number }): boolean {
    const entry = resourceEntry(payload)
    const target = regionAtPoint(items, point, item => !!readRegion(item.stylePayload) || !!readTicket(item.stylePayload)
      || (entry?.kind === 'image' && readBlock(item.stylePayload)?.kind === 'message'))
    if (target && readBlock(target.stylePayload) && entry?.path) {
      const stylePayload = JSON.stringify({ ...parseStylePayload(target.stylePayload), weeklyBlock: { ...readBlock(target.stylePayload), photo: entry.path } })
      if (!readBlock(stylePayload)?.photo) return false
      updateItem(target.draftId, { stylePayload })
      setSelectedItemId(target.draftId)
      return true
    }
    if (target && readTicket(target.stylePayload)) {
      if (entry?.kind === 'image' && entry.path) {
        const withImage = patchTicket(target, { image: entry.path })
        if (!readTicket(withImage.stylePayload)?.style.image) return false
        setItems(current => current.map(row => row.draftId === target.draftId ? withImage : row))
      } else if (entry?.kind === 'note' && (entry.title || entry.text)) {
        const updated = patchTicket(target, { setlist: false, date: entry.date.slice(0, 16).replace('T', ' ') })
        updated.stylePayload = JSON.stringify({ ...parseStylePayload(updated.stylePayload), noteCard: { titleText: entry.title, bodyText: entry.text } })
        setItems(current => current.map(row => row.draftId === target.draftId ? updated : row))
      } else return false
      setSelectedItemId(target.draftId)
      return true
    }
    if (!target || !entry) return false
    setItems(current => collectRegionEntry(current, target.draftId, entry, payload.kind === 'staged' ? payload.id : undefined))
    return true
  }

  function removeItem(itemId: string) {
    setItems(current => removeRegionAware(current, [itemId]))
    setSelectedItemId((current) => current === itemId ? null : current)
  }

  function changeLayer(itemId: string, action: LayerAction) {
    setItems((current) => reorderDraftLayer(current, itemId, action))
  }

  function addDraftItem(payload: DragPayload, point?: { x: number; y: number }) {
    if (point && collectResource(payload, point)) return
    if (payload.kind === 'staged') {
      placeStagedItem(payload.id, point)
      return
    }
    if ((payload.kind === 'note' && placedNoteIds.has(payload.id)) || (payload.kind === 'illustration' && placedIllustrationIds.has(payload.id))) return
    const base = getDraftItemBase(payload)
    if (!base) return
    const pageSize = getJournalPageSize(orientation)
    const x = point ? point.x - base.width / 2 : pageSize.width / 2 - base.width / 2
    const y = point ? point.y - base.height / 2 : pageSize.height / 2 - base.height / 2
    let draftItem: JournalDraftItem = {
      ...base,
      draftId: createDraftId(),
      x: Math.max(24, Math.min(x, pageSize.width - base.width - 24)),
      y: Math.max(24, Math.min(y, pageSize.height - base.height - 24)),
      zIndex: Math.max(0, ...items.map((item) => item.zIndex)) + 1,
    }
    if (payload.kind === 'note' || payload.kind === 'illustration' || payload.kind === 'journal-image') {
      const templateSlot = getAvailableTemplateSlot(selectedTemplateId, items, payload.kind === 'journal-image' ? 'illustration' : payload.kind, orientation, point)
      if (templateSlot && selectedTemplateId) {
        draftItem = placeDraftItemInTemplateSlot(draftItem, selectedTemplateId, templateSlot)
      }
    }
    setItems((current) => materializeRegions([...current, draftItem]))
    setSelectedItemId(draftItem.draftId)
  }

  /** Click or drop a drawer resource onto the work board: stage it for later placement. */
  function stageDraftItem(payload: DragPayload) {
    if (payload.kind === 'staged') return
    if (payload.kind === 'note') {
      const note = notesById.get(payload.id)
      if (note && readNoteParts(note).length > 1) {
        setPickingNote(note)
        return
      }
    }
    if ((payload.kind === 'note' && placedNoteIds.has(payload.id)) || (payload.kind === 'illustration' && placedIllustrationIds.has(payload.id))) return
    const base = getDraftItemBase(payload)
    if (!base) return
    const draftItem: JournalDraftItem = {
      ...base,
      draftId: createDraftId(),
      staged: true,
      x: 0,
      y: 0,
      zIndex: Math.max(0, ...items.map((item) => item.zIndex)) + 1,
    }
    setItems((current) => materializeRegions([...current, draftItem]))
  }

  /** Move a staged chip onto the page (drop point or center). */
  function placeStagedItem(draftId: string, point?: { x: number; y: number }) {
    const pageSize = getJournalPageSize(orientation)
    const nextZ = Math.max(0, ...items.map((item) => item.zIndex)) + 1
    setItems((current) => materializeRegions(current.map((item) => {
      if (item.draftId !== draftId) return item
      const x = point ? point.x - item.width / 2 : pageSize.width / 2 - item.width / 2
      const y = point ? point.y - item.height / 2 : pageSize.height / 2 - item.height / 2
      const kind = item.itemType === 'image' ? 'illustration' : item.itemType
      const templateSlot = (kind === 'note' || kind === 'illustration') ? getAvailableTemplateSlot(selectedTemplateId, current.filter(entry => entry.draftId !== draftId), kind, orientation, point) : null
      if (templateSlot && selectedTemplateId) return placeDraftItemInTemplateSlot({ ...item, staged: false }, selectedTemplateId, templateSlot)
      return {
        ...item,
        templateSlotId: undefined,
        staged: false,
        x: Math.max(24, Math.min(x, pageSize.width - item.width - 24)),
        y: Math.max(24, Math.min(y, pageSize.height - item.height - 24)),
        zIndex: nextZ,
      }
    })))
    setSelectedItemId(draftId)
  }

  /** Return a canvas item to the work board. */
  function stageExistingItem(draftId: string) {
    setItems(current => updateRegionItems(current, { ...detachRegionItem(items.find(item => item.draftId === draftId)!), staged: true, templateSlotId: undefined }))
    setSelectedItemId((current) => current === draftId ? null : current)
  }

  function getDraftItemBase(payload: DragPayload): Omit<JournalDraftItem, 'draftId' | 'x' | 'y' | 'zIndex'> | null {
    if (payload.kind === 'region' && (payload.id === 'heading' || payload.id === 'message')) return createBlock(payload.id)
    if (payload.kind === 'region' && payload.id === 'ticket') {
      return createTicket({ title: t('ticket.name') }, items.filter(item => readTicket(item.stylePayload)).length)
    }
    if (payload.kind === 'region') return createRegionItem(payload.id === 'strips' ? 'strips' : 'notes', '')
    if (payload.kind === 'note') {
      const note = notesById.get(payload.id)
      return {
        itemType: 'note',
        sourceId: payload.id,
        stylePayload: createNoteCardStylePayload(note, { backgroundColor: '#fff7d6' }),
        width: 260,
        height: 178,
        rotation: -2,
      }
    }
    if (payload.kind === 'illustration') {
      const imageSize = getDefaultIllustrationItemSize(illustrationsById.get(payload.id))
      return {
        itemType: 'illustration',
        sourceId: payload.id,
        stylePayload: createImageStylePayload(),
        width: imageSize.width,
        height: imageSize.height,
        rotation: 2,
      }
    }
    if (payload.kind === 'journal-image') {
      const image = journalImagesById.get(payload.id)
      const scale = image?.width && image.width > 560 ? 560 / image.width : 1
      return {
        itemType: 'image',
        sourceId: payload.id,
        stylePayload: createImageStylePayload(),
        width: Math.round((image?.width || 480) * scale),
        height: Math.round((image?.height || 360) * scale),
        rotation: 1,
      }
    }
    const material = getJournalMaterialDefinition(payload.id)
    if (!material) return null
    return {
      itemType: 'material',
      materialId: material.id,
      materialSnapshot: getMaterialSnapshot(material),
      stylePayload: JSON.stringify(material.defaultStyle),
      width: material.defaultWidth,
      height: material.defaultHeight,
      rotation: material.defaultRotation,
    }
  }

  async function handleImportImages(files: FileList | File[]) {
    const list = Array.from(files)
    if (list.length === 0 || !selectedOshiId) return
    setImportingImages(true)
    try {
      const created: JournalImage[] = []
      for (const file of list) {
        if (validateJournalImageFile(file)) continue
        created.push(await storeJournalImage(file, selectedOshiId))
      }
      if (created.length === 0) return
      setJournalImages((current) => [...created, ...current])
      const newItems: JournalDraftItem[] = created.map((image, index) => {
        const scale = image.width && image.width > 560 ? 560 / image.width : 1
        return {
          draftId: createDraftId(),
          itemType: 'image',
          sourceId: image.id,
          stylePayload: createImageStylePayload(),
          staged: true,
          x: 0,
          y: 0,
          width: Math.round((image.width || 480) * scale),
          height: Math.round((image.height || 360) * scale),
          rotation: 1,
          zIndex: Math.max(0, ...items.map((item) => item.zIndex)) + 1 + index,
        }
      })
      setItems((current) => [...current, ...newItems])
    } finally {
      setImportingImages(false)
    }
  }

  async function handleSubmit() {
    if (!selectedOshiId) return
    setCreating(true)
    setError('')
    protection.startSave()
    try {
      const draft = {
        oshiId: selectedOshiId,
        title: title.trim() || t('journalEditor.defaultPageTitle'),
        description,
        dateLabel,
        background,
        orientation,
        items,
        stamp: stampDraft,
      }
      if (editMode) {
        await onSaveDraft?.(draft)
        protection.saveSucceeded()
        navigate(`/journal/pages/${pageId}/edit?view=1`, { replace: true })
        return
      }
      const page = await createJournalPageFromDraft({ ...draft, bookId: targetBookId, stamp: stampDraft })
      protection.saveSucceeded()
      navigate(`/journal/pages/${page.id}/edit?view=1`, { replace: true })
    } catch (err) {
      protection.saveFailed()
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="relative flex h-full w-full min-h-0 min-w-0 flex-col bg-bg-primary">
      <datalist id="journal-oshi-names">{oshis.map(oshi => <option key={oshi.id} value={oshi.name} />)}</datalist>
      {creating && <div className="absolute inset-0 z-[100] cursor-wait bg-bg-primary/20" aria-label={t('journalEditor.setup.saving')} />}
      <header className={`${PAGE_HEADER_CLASS} gap-3 ${step.id === 'setup' ? '' : 'page-full-width'}`}>
        {editMode ? (
          <button type="button" onClick={onCancelEdit} className="rounded-lg p-2 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-primary" title={t('journalEditor.back')}><ArrowLeft size={22} /></button>
        ) : (
          <button type="button" onClick={() => navigate('/journal')} className="rounded-lg p-2 text-text-muted transition-colors hover:bg-bg-secondary hover:text-text-primary" title={t('journalEditor.back')}><ArrowLeft size={22} /></button>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">{t('nav.journalCreate')}</p>
          <h1 className="truncate text-2xl font-bold text-text-primary">{editMode ? t('journalCreate.editTitle') : t('journalCreate.title')}</h1>
        </div>
        <span className="hidden text-xs text-text-muted lg:inline" role="status">{protection.storageFailed ? t('journalEdit.draftFailed') : protection.dirty && protection.savedAt ? t('journalEdit.draftSaved') : ''}</span>
<button type="button" disabled={!editor.canUndo} onClick={undo} title={t('journalEdit.undo')} className="rounded-lg p-2 text-text-muted disabled:opacity-30"><Undo2 size={18} /></button>
<button type="button" disabled={!editor.canRedo} onClick={redo} title={t('journalEdit.redo')} className="rounded-lg p-2 text-text-muted disabled:opacity-30"><Redo2 size={18} /></button>
<button type="button" onClick={() => setStepIndex(stepIndex === 0 ? 1 : 0)} title={t('journalCreate.step.setup')} className="rounded-lg p-2 text-text-muted"><Settings2 size={18} /></button>
{error && <span className="hidden max-w-72 truncate text-xs text-red-400 md:inline">{error}</span>}
        <Button variant="primary" size="sm" onClick={handleSubmit} disabled={!canSubmit}>
          {creating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {creating ? (editMode ? t('journalEditor.setup.saving') : t('journalCreate.creating')) : (editMode ? t('journalEditor.setup.save') : t('journalCreate.create'))}
        </Button>
      </header>

      <AnimatePresence mode="wait">
        {step.id === 'setup' ? (
          <motion.div key="setup" className="flex min-h-0 flex-1 flex-col" {...pageTransition}>
            <JournalSetupStep
              previewItems={items}
              oshis={oshis}
              selectedOshiId={selectedOshiId}
              onOshiChange={changeOshi}
              title={title}
              onTitleChange={setTitle}
              dateLabel={dateLabel}
              onDateLabelChange={setDateLabel}
              description={description}
              onDescriptionChange={setDescription}
              background={background}
              onBackgroundChange={setBackground}
              orientation={orientation}
              onOrientationChange={handleOrientationChange}
              templateId={selectedTemplateId}
              editMode={editMode}
              reusableLayouts={reusableLayouts}
              availableTemplateIds={availableTemplateIds}
              recentPages={recentPages}
              loadingLayout={loadingLayout}
              onReusePage={id => void reusePage(id)}
              onSaveTemplate={() => setTemplateName(title || t('journalEdit.myTemplates'))}
              onTemplateChange={requestTemplateChange}
              onNext={() => setStepIndex(1)}
            />
          </motion.div>
        ) : (
          <motion.div key="draft" className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden" {...pageTransition}>
            <JournalStepRail stepId={step.id} onStepChange={(nextStep) => setStepIndex(STEPS.findIndex((item) => item.id === nextStep))} onHoverChange={setDrawerHoverOpen} />
            <JournalEdgeDrawer
              open={drawerOpen}
              pinned={drawerPinned}
              dock={effectiveDrawerDock}
              motionSeconds={timing.panel}
              onPinnedChange={setDrawerPinned}
              onDockChange={setDrawerDock}
              onHoverChange={setDrawerHoverOpen}
              label={t(step.labelKey as never)}
            >
              <AnimatePresence mode="wait">
                <motion.div key={step.id} initial={{ opacity: 0, x: effectiveDrawerDock === 'right' ? 10 : -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: effectiveDrawerDock === 'right' ? -10 : 10 }} transition={{ duration: timing.viewEnter, ease: 'easeOut' }}>
                  {step.id === 'notes' && <JournalNotesDrawer notes={notes} loading={loadingResources} query={noteQuery} filter={noteFilter} page={notePage} placedIds={placedNoteIds} onQueryChange={setNoteQuery} onFilterChange={setNoteFilter} onPageChange={setNotePage} onPickParts={setPickingNote} onPointerPlace={startPointerResourceDrag} />}
                  {step.id === 'images' && <JournalImagesDrawer illustrations={selectableIllustrations} journalImages={journalImages.filter(image => !image.archived)} placedJournalImageIds={placedJournalImageIds} loading={loadingResources} query={imageQuery} filter={imageFilter} page={imagePage} placedIds={placedIllustrationIds} onQueryChange={setImageQuery} onFilterChange={setImageFilter} onPageChange={setImagePage} onPointerPlace={startPointerResourceDrag} />}
                  {step.id === 'materials' && <JournalMaterialsDrawer kind={materialKind} group={materialGroup} page={materialPage} onKindChange={setMaterialKind} onGroupChange={setMaterialGroup} onPageChange={setMaterialPage} onPointerPlace={startPointerResourceDrag} />}
                  {step.id === 'regions' && <JournalRegionsDrawer items={items} selectedId={selectedItemId} onSelect={setSelectedItemId} onRemove={removeItem} onPointerPlace={startPointerResourceDrag} onAdd={kind => addDraftItem({ kind: 'region', id: kind })} />}
                  {step.id === 'stamp' && <JournalStampDrawer value={stampDraft} placing={Boolean(stampPlacementDraft)} onClear={() => { setStampDraft(null); setStampPlacementDraft(null) }} onStartPlacement={setStampPlacementDraft} onCancelPlacement={() => setStampPlacementDraft(null)} />}
                  {step.id === 'review' && <JournalReviewDrawer title={title} dateLabel={dateLabel} description={description} background={background} orientation={orientation} templateId={selectedTemplateId} itemCount={items.length} stamp={stampDraft} creating={creating} canCreate={canSubmit} onCreate={handleSubmit} submitLabel={editMode ? t('journalEditor.setup.save') : t('journalCreate.create')} submittingLabel={editMode ? t('journalEditor.setup.saving') : t('journalCreate.creating')} />}
                </motion.div>
              </AnimatePresence>
            </JournalEdgeDrawer>

            <JournalDraftCanvas
              busy={creating}
              background={background}
              orientation={orientation}
              templateId={selectedTemplateId}
              items={items}
              notesById={notesById}
              illustrationsById={illustrationsById}
              journalImagesById={journalImagesById}
              selectedItemId={selectedItemId}
              zoom={zoom}
              stamp={stampDraft}
              stampPlacementDraft={stampPlacementDraft}
              stampSoundEnabled
              onZoomChange={setZoom}
              onSelectItem={setSelectedItemId}
              onUpdateItem={updateItem}
              onUpdateItems={updateMany}
              onFinalizeRegion={id => { setItems(current => finalizeStrips(current, id)); setSelectedItemId(null) }}
              onRemoveItem={removeItem}
              onRemoveItems={ids => setItems(current => removeRegionAware(current, ids))}
              onStageItems={ids => updateMany(items.filter(item => ids.includes(item.draftId)).map(item => ({ ...item, staged: true, templateSlotId: undefined })))}
              onChangeLayer={changeLayer}
              onDropResource={addDraftItem}
              onStageItem={stageExistingItem}
              onDragStartStaged={(item, event) => startPointerResourceDrag({ kind: 'staged', id: item.draftId }, event)}
              onImportFiles={handleImportImages}
              importing={importingImages}
              onStampPlace={setStampDraft}
              onStampPlacementComplete={() => setStampPlacementDraft(null)}
              onStampPlacementCancel={() => setStampPlacementDraft(null)}
            />


          </motion.div>
        )}
      </AnimatePresence>

      <Modal open={templateName !== null} onClose={() => { if (!savingTemplate) setTemplateName(null) }} title={t('journalEdit.saveTemplate')}>
        <label className="grid gap-2 text-sm text-text-secondary">{t('journalEdit.templateName')}<input autoFocus value={templateName || ''} onChange={event => setTemplateName(event.target.value)} className="rounded-lg border border-border-color bg-bg-primary p-3" /></label>
        <div className="mt-4 flex justify-end"><Button variant="primary" disabled={savingTemplate || !templateName?.trim()} onClick={() => void saveTemplate()}>{t('journalEditor.setup.save')}</Button></div>
      </Modal>
      {templateNotice && <div role="status" className="absolute bottom-5 left-5 z-[90] rounded-xl bg-bg-card p-3 text-accent shadow-lg">{t('journalEdit.templateSaved')}</div>}
      <Modal open={Boolean(protection.recovery)} onClose={() => {}} title={t('journalEdit.recoverTitle')}>
        <p className="mb-4 text-sm text-text-secondary">{t('journalEdit.recoverBody')}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={protection.resolveRecovery}>{t('journalEdit.discardDraft')}</Button>
          <Button variant="primary" onClick={() => { if (protection.recovery) { if (protection.recovery.templateSnapshot) registerJournalTemplate(protection.recovery.templateSnapshot); changeDocument({ ...protection.recovery, items: materializeRegions(protection.recovery.items) }); setStepIndex(1) }; protection.resolveRecovery() }}>{t('journalEdit.recover')}</Button>
        </div>
      </Modal>
      <Modal open={protection.leaving} onClose={protection.cancelLeave} title={t('journalEdit.leaveTitle')}>
        <p className="mb-4 text-sm text-text-secondary">{t('journalEdit.leaveBody')}</p>
        {protection.storageFailed && <p role="alert" className="mb-3 text-red-400">{t('journalEdit.draftFailed')}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={protection.cancelLeave}>{t('journalEdit.stay')}</Button>
          <Button disabled={creating} onClick={() => void protection.leave(false)}>{t('journalEdit.discardLeave')}</Button>
          <Button disabled={creating} variant="primary" onClick={() => void protection.leave(true)}>{t('journalEdit.keepLeave')}</Button>
        </div>
      </Modal>
      <Modal open={pendingTemplateId !== undefined} onClose={() => setPendingTemplateId(undefined)} title={t('journalTemplates.switchConfirm.title')}>
        <div className="grid gap-4">
          <p className="text-sm leading-relaxed text-text-secondary">{t('journalTemplates.switchConfirm.body')}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPendingTemplateId(undefined)}>{t('common.cancel')}</Button>
            <Button variant="primary" size="sm" onClick={() => { applyTemplate(pendingTemplateId ?? null); setPendingTemplateId(undefined) }}>{t('journalTemplates.switchConfirm.apply')}</Button>
          </div>
        </div>
      </Modal>
      {pickingNote && <JournalReflectionPicker note={pickingNote} mainPlaced={placedNoteIds.has(pickingNote.id)}
        onClose={() => setPickingNote(null)} onStage={clips => {
          setItems(current => stageReflections(current, pickingNote, clips))
          setDrawerHovered(false)
          setSelectedItemId(null)
          setPickingNote(null)
        }} />}
      <DragGhostPreview ghost={dragGhost} items={items} notesById={notesById} illustrationsById={illustrationsById} journalImagesById={journalImagesById} />
    </div>
  )
}

function DragGhostPreview({ ghost, items, notesById, illustrationsById, journalImagesById }: { ghost: DragGhost; items: JournalDraftItem[]; notesById: Map<string, Note>; illustrationsById: Map<string, Illustration>; journalImagesById: Map<string, JournalImage> }) {
  const { t } = useI18n()
  if (!ghost) return null
  let payload = ghost.payload
  if (payload.kind === 'staged') {
    const stagedItem = items.find((item) => item.draftId === (payload as { id: string }).id)
    if (!stagedItem) return null
    const paper = paperEntry(stagedItem)
    if (paper?.text) return createPortal(
      <div className="pointer-events-none fixed z-[120] w-40 -translate-x-1/2 -translate-y-1/2 rotate-[-2deg] rounded-lg bg-[#ffe3ec] p-3 text-xs text-[#604058] shadow-xl"
        style={{ left: ghost.x, top: ghost.y }}><p className="line-clamp-4">{paper.text}</p></div>, document.body)
    payload = stagedItem.itemType === 'material'
      ? { kind: 'material', id: stagedItem.materialId || '' }
      : stagedItem.itemType === 'image'
        ? { kind: 'journal-image', id: stagedItem.sourceId || '' }
        : { kind: stagedItem.itemType, id: stagedItem.sourceId || '' } as DragPayload
  }
  const style = { left: ghost.x, top: ghost.y }
  if (payload.kind === 'region') return createPortal(<div className="pointer-events-none fixed z-[120] rounded-xl border border-border-color bg-bg-card p-5 text-accent shadow-xl" style={style}>{t(payload.id === 'heading' ? 'report.heading' : payload.id === 'message' ? 'report.message' : payload.id === 'ticket' ? 'ticket.name' : payload.id === 'strips' ? 'journalRegions.strips' : 'journalRegions.notes')}</div>, document.body)
  if (payload.kind === 'material') {
    const material = getJournalMaterialDefinition(payload.id)
    if (!material) return null
    return createPortal(<div className="pointer-events-none fixed z-[120] h-20 w-24 -translate-x-1/2 -translate-y-1/2 rotate-[-4deg] opacity-90 drop-shadow-xl" style={style}><JournalMaterialTile fill material={material} /></div>, document.body)
  }
  if (payload.kind === 'journal-image') {
    const image = journalImagesById.get(payload.id)
    return createPortal(<div className="pointer-events-none fixed z-[120] h-24 w-32 -translate-x-1/2 -translate-y-1/2 rotate-2 overflow-hidden rounded-xl border border-border-color bg-bg-card/95 shadow-xl" style={style}>
      {image && <MediaImage path={image.file_path} alt={image.original_filename} className="h-full w-full object-cover" reserveHeight={false} eager />}
    </div>, document.body)
  }
  if (payload.kind === 'illustration') {
    const illustration = illustrationsById.get(payload.id)
    return createPortal(<div className="pointer-events-none fixed z-[120] flex h-20 w-28 -translate-x-1/2 -translate-y-1/2 rotate-2 items-center gap-2 rounded-xl border border-border-color bg-bg-card/95 p-3 text-accent shadow-xl" style={style}><ImageIcon size={22} /><span className="min-w-0 truncate text-sm font-semibold text-text-primary">{illustration?.title || t('common.untitled')}</span></div>, document.body)
  }
  const note = notesById.get(payload.kind === 'note' ? payload.id : '')
  return createPortal(<div className="pointer-events-none fixed z-[120] h-20 w-32 -translate-x-1/2 -translate-y-1/2 rotate-[-2deg] rounded-xl border border-border-color bg-[#fff7d6] p-3 shadow-xl" style={style}><p className="truncate text-sm font-semibold text-text-primary">{note?.title || t('common.untitled')}</p><p className="mt-1 line-clamp-2 text-xs text-text-muted">{note?.plain_text || t('common.noContent')}</p></div>, document.body)
}

function readStoredDrawerDock(): JournalDrawerDock {
  const value = readLocalStorage(DRAWER_DOCK_STORAGE_KEY)
  return value === 'right' || value === 'top' || value === 'bottom' || value === 'left' ? value : 'left'
}

function createDraftId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function stampToInput(stamp: Stamp | StampInput): StampInput {
  return {
    template_id: stamp.template_id,
    template_snapshot: stamp.template_snapshot,
    label: stamp.label,
    color: stamp.color,
    position: stamp.position,
    x: stamp.x,
    y: stamp.y,
    rotation: stamp.rotation,
    size: stamp.size,
    opacity: stamp.opacity,
  }
}
