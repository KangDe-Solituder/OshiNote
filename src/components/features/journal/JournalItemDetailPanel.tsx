import { defaultClosing, defaultThanks, readBlock } from '../../../features/journal/ticketReport'
import { readTicket, ticketSticker, ticketInks, type TicketStyle } from '../../../features/journal/tickets'
import { useState } from 'react'
import { TicketDecal } from './JournalTicket'
import { JournalMaterialsDrawer } from './JournalResourceDrawers'
import { Modal } from '../../ui/Modal'
import type { JournalStickerGroup } from '../../../features/journal/journalMaterials'
import { JournalNumberField as NumberField } from './JournalNumberField'
import { getDraftSizeLimits, isAspectLocked, isItemLocked, resizeDraftItem } from '../../../features/journal/journalEditing'
import { JournalLayerControls } from './JournalLayerControls'
import type { LayerAction } from '../../../features/journal/journalEditing'
import clsx from 'clsx'
import { Trash2, X } from 'lucide-react'
import type { Illustration, JournalDraftItem, JournalPageOrientation, Note } from '../../../types'
import { useI18n } from '../../../i18n/useI18n'
import { type JournalLayoutInput } from '../../../features/journal/journalLayout'
import { getJournalMaterialDefinition } from '../../../features/journal/journalMaterials'
import {
  getDraftImageItemStyle,
  getDraftNoteCardStyle,
  getMaterialStylePayload,
  patchStylePayload,
  type ImageItemStyle,
  type NoteCardStyle,
} from '../../../features/journal/journalItemStyles'
import { asNumber, asString, isRecord, safeJsonParse } from '../../../utils/safeJson'
import { Button } from '../../ui/Button'
import { getItemLayout } from './journalDraftCanvasGeometry'
import { readRegion, writeRegion } from '../../../features/journal/journalRegions'
import { JournalRegionControls } from './JournalRegionControls'

export interface JournalItemDetailPanelProps {
  layer: number
  onChangeLayer: (action: LayerAction) => void
  item: JournalDraftItem
  note?: Note
  illustration?: Illustration
  orientation: JournalPageOrientation
  onUpdateItem: (itemId: string, layout: JournalLayoutInput & { zIndex?: number; stylePayload?: string }) => void
  onRemoveItem: (itemId: string) => void
  onFinalizeRegion: (id: string) => void
  onFitHeight: () => void
  onClose: () => void
}

export function JournalItemDetailPanel({ layer, onChangeLayer, item, note, illustration, orientation, onUpdateItem, onRemoveItem, onFitHeight, onClose, onFinalizeRegion }: JournalItemDetailPanelProps) {
  const { t } = useI18n()
  const region = readRegion(item.stylePayload)
  const ticket = readTicket(item.stylePayload)
  const block = readBlock(item.stylePayload)
  const patchBlock = (change: Partial<NonNullable<typeof block>>) => updateStylePayload(item, { weeklyBlock: { ...block, ...change } }, onUpdateItem)
  if (region) return <aside data-journal-detail-panel="true" data-region-controls="true" className="absolute left-3 top-16 z-[85] max-h-[70%] w-64 overflow-y-auto rounded-2xl border border-border-color bg-bg-card/95 p-4 shadow-2xl backdrop-blur">
    <div className="mb-3 flex items-center justify-between text-sm font-bold text-text-primary"><span>{t(`journalRegions.${region.kind}`)}</span><button onClick={onClose} title={t('common.cancel')}><X size={16} /></button></div>
    <fieldset disabled={isItemLocked(item)} className="grid gap-3 disabled:opacity-40">
      {region.kind === 'strips' && <Button variant="primary" size="sm" onClick={() => onFinalizeRegion(item.draftId)}>{t('journalRegions.confirmStrips')}</Button>}
      <JournalRegionControls region={region} onChange={next => onUpdateItem(item.draftId, { ...getItemLayout(item), stylePayload: writeRegion(item, next).stylePayload })} />
    </fieldset>
  </aside>
  return (
    <aside data-journal-detail-panel="true" className="absolute bottom-20 right-3 top-16 z-[85] w-72 max-w-[85vw] overflow-y-auto rounded-2xl border border-border-color bg-bg-card/95 p-4 shadow-2xl backdrop-blur">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{t('journalCreate.detailPanel')}</p>
          <h2 className="mt-1 text-base font-bold text-text-primary">{block ? t(`report.${block.kind}`) : getDetailTitle(item, note, illustration, t)}</h2>
        </div>
        <button type="button" className="rounded-lg p-2 text-text-muted hover:bg-bg-secondary hover:text-text-primary" onClick={onClose} title={t('common.cancel')}><X size={16} /></button>
      </div>
      <div className="grid gap-4">
        <ToggleField label={t('journalEdit.lock')} checked={isItemLocked(item)} onChange={locked => updateStylePayload(item, { locked }, onUpdateItem)} />
        <fieldset disabled={isItemLocked(item)} className="grid gap-4 disabled:opacity-50">
        <JournalLayerControls layer={layer} onChange={onChangeLayer} />
        {!ticket && !block && (item.itemType === 'note' || getJournalMaterialDefinition(item.materialId)?.kind === 'paper') && <Button size="sm" onClick={onFitHeight}>{t('journalEdit.fitHeight')}</Button>}
        {block?.kind === 'heading' && <>
          <TextField label={t('journalEditor.setup.pageTitle')} value={block.title ?? (block.autoTitle || '今週の推し活')} onChange={title => patchBlock({ title })} />
          <TextField label={t('journalEditor.setup.dateLabel')} value={block.date ?? block.autoDate ?? ''} onChange={date => patchBlock({ date })} />
          <TextField list="journal-oshi-names" label={t('journalEditor.setup.oshi')} value={block.name ?? block.autoName ?? ''} onChange={name => patchBlock({ name })} />
          <Button size="sm" onClick={() => patchBlock({ title: undefined, date: undefined, name: undefined })}>{t('report.sync')}</Button>
        </>}
        {block?.kind === 'message' && <>
          <TextAreaField label={t('report.thanks')} value={block.thanks ?? defaultThanks} rows={2} onChange={thanks => patchBlock({ thanks })} />
          <TextAreaField label={t('report.closing')} value={block.closing ?? defaultClosing} rows={3} onChange={closing => patchBlock({ closing })} />
          <p className="text-xs leading-relaxed text-text-muted">{t('report.photo')}</p>
          {block.photo && <Button size="sm" onClick={() => patchBlock({ photo: '' })}>{t('report.clear')}</Button>}
        </>}
        {ticket && <TicketFields ticket={ticket} update={change => updateStylePayload(item, change, onUpdateItem)} />}
        <LayoutNumberControls item={item} orientation={orientation} onUpdateItem={onUpdateItem} />
        {item.itemType === 'note' && <NoteDetailControls item={item} note={note} onUpdateItem={onUpdateItem} />}
        {(item.itemType === 'illustration' || item.itemType === 'image') && <ImageDetailControls item={item} orientation={orientation} onUpdateItem={onUpdateItem} />}
        {!ticket && !block && item.itemType === 'material' && <MaterialDetailControls item={item} orientation={orientation} onUpdateItem={onUpdateItem} />}
        <Button variant="ghost" size="sm" className="w-full text-red-500" onClick={() => onRemoveItem(item.draftId)}>
          <Trash2 size={15} />
          {t('journalInspector.removeFromPage')}
        </Button>
        </fieldset>
      </div>
    </aside>
  )
}

function TicketFields({ ticket, update }: { ticket: NonNullable<ReturnType<typeof readTicket>>; update: (change: Record<string, unknown>) => void }) {
  const { t } = useI18n()
  const { title, body, style } = ticket
  const [picking, setPicking] = useState(false)
  const [group, setGroup] = useState<'all' | JournalStickerGroup>('all')
  const [page, setPage] = useState(1)
  const change = (patch: Partial<TicketStyle>) => update({ ticket: { version: 1, ...style, ...patch } })
  return <>
    <div className="flex justify-between">{ticketInks.map(({ stub, accent }, tone) =>
      <button type="button" key={tone} aria-label={t('ticket.tone') + (tone + 1)} aria-pressed={style.tone === tone} onClick={() => change({ tone })}
        className="h-8 w-9 rounded-md border-r-8 aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: stub, borderColor: accent }} />)}</div>
    <div className="flex items-center gap-2">
      <Button type="button" size="sm" variant="secondary" className="min-h-11 flex-1" onClick={() => setPicking(true)}>
        {style.sticker !== 'none' && <TicketDecal style={style} size={29} />}
        {t('ticket.chooseSticker')}
      </Button>
      <button type="button" aria-label={t('ticket.noSticker')} title={t('ticket.noSticker')}
        className="grid h-9 w-9 place-items-center rounded-lg text-text-muted hover:bg-bg-secondary"
        disabled={style.sticker === 'none'} onClick={() => change({ sticker: 'none', stickerAsset: undefined, stickerBackground: undefined })}>
        <X size={17} />
      </button>
    </div>
    {style.sticker !== 'none' && <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-text-muted">
      <span className="mr-auto">{t('ticket.stickerBackground')}</span>
      <button type="button" aria-pressed={!style.stickerBackground} onClick={() => change({ stickerBackground: undefined })}
        className="rounded-lg px-2 py-1.5 hover:bg-bg-secondary aria-pressed:bg-accent/10 aria-pressed:text-accent">{t('ticket.transparent')}</button>
      <button type="button" title={t('ticket.white')} aria-label={t('ticket.white')} aria-pressed={style.stickerBackground === '#ffffff'}
        onClick={() => change({ stickerBackground: '#ffffff' })} className="h-6 w-6 rounded-full border border-border-color bg-white aria-pressed:ring-2 aria-pressed:ring-accent" />
      <label title={t('ticket.stickerBackground')} className="block h-6 w-6 overflow-hidden rounded-full ring-1 ring-border-color focus-within:ring-2 focus-within:ring-accent"
        style={{ background: style.stickerBackground && style.stickerBackground !== '#ffffff' ? style.stickerBackground : 'conic-gradient(#ff9fb2,#fbd89b,#90dbbc,#8cb8f4,#d59cff,#ff9fb2)' }}>
        <input type="color" aria-label={t('ticket.stickerBackground')} className="h-full w-full cursor-pointer opacity-0"
          value={style.stickerBackground || '#ffffff'} onChange={event => change({ stickerBackground: event.target.value })} />
      </label>
    </div>}
    {picking && <Modal open title={t('ticket.chooseSticker')} onClose={() => setPicking(false)} contentClassName="max-w-xl">
      <JournalMaterialsDrawer kind="sticker" group={group} page={page} selectedId={style.stickerAsset?.id}
        onGroupChange={next => { setGroup(next); setPage(1) }} onPageChange={setPage}
        onChoose={material => {
          const asset = ticketSticker(material)
          if (!asset) return
          change({ sticker: asset.icon || 'image', stickerAsset: asset })
          setPicking(false)
        }} />
    </Modal>}
    <p className="text-xs text-text-muted">{t('ticket.drop')}</p>
    {style.image && <Button variant="secondary" size="sm" onClick={() => change({ image: '' })}>{t('ticket.clear')}</Button>}
    <TextField label={t('journalCreate.detail.paperTitle')} value={title} onChange={titleText => update({ noteCard: { titleText, bodyText: body } })} />
    <TextAreaField label={t('journalCreate.detail.paperBody')} rows={4} value={body} onChange={bodyText => update({ noteCard: { titleText: title, bodyText } })} />
    <RangeField label={t('journalCreate.detail.fontSize')} value={style.scale} min={.6} max={1.6} step={.05} onChange={scale => change({ scale })} />
    <TextField label={t('ticket.date')} value={style.date} onChange={date => change({ date })} />
    <TextField label={t('ticket.platform')} value={style.platform} onChange={platform => change({ platform })} />
    <TextField label={t('ticket.serial')} value={style.serial} onChange={serial => change({ serial })} />
  </>
}

function NoteDetailControls({ item, note, onUpdateItem }: { item: JournalDraftItem; note?: Note; onUpdateItem: JournalItemDetailPanelProps['onUpdateItem'] }) {
  const { t } = useI18n()
  const noteCard = getDraftNoteCardStyle(item, note, t('common.untitled'), t('common.noContent'))
  function update(change: Partial<NoteCardStyle>) { updateStylePayload(item, { noteCard: { ...noteCard, ...change } }, onUpdateItem) }
  return (
    <>
      <ToggleField label={t('journalCreate.detail.titleVisible')} checked={noteCard.titleVisible} onChange={(value) => update({ titleVisible: value })} />
      <TextField label={t('journalCreate.detail.titleText')} value={noteCard.titleText} onChange={(value) => update({ titleText: value })} />
      <TextAreaField label={t('journalCreate.detail.bodyText')} value={noteCard.bodyText} onChange={(value) => update({ bodyText: value })} rows={5} />
      <SelectField label={t('journalCreate.detail.fontFamily')} value={noteCard.fontFamily} options={FONT_OPTIONS} onChange={(value) => update({ fontFamily: value })} />
      <RangeField label={t('journalCreate.detail.fontSize')} value={noteCard.fontSize} min={10} max={28} step={1} onChange={(value) => update({ fontSize: value })} />
      <RangeField label={t('journalCreate.detail.fontWeight')} value={noteCard.fontWeight} min={300} max={800} step={100} onChange={(value) => update({ fontWeight: value })} />
      <RangeField label={t('journalCreate.detail.lineHeight')} value={noteCard.lineHeight} min={1.1} max={1.9} step={0.1} onChange={(value) => update({ lineHeight: value })} />
      <ColorField label={t('journalCreate.detail.textColor')} value={noteCard.textColor} onChange={(value) => update({ textColor: value })} />
      <ColorField label={t('journalCreate.detail.backgroundColor')} value={noteCard.backgroundColor} onChange={(value) => update({ backgroundColor: value })} />
      <RangeField label={t('journalCreate.detail.padding')} value={noteCard.padding} min={6} max={28} step={1} onChange={(value) => update({ padding: value })} />
      <RangeField label={t('journalCreate.detail.radius')} value={noteCard.radius} min={0} max={28} step={1} onChange={(value) => update({ radius: value })} />
      <ToggleField label={t('journalCreate.detail.showTags')} checked={noteCard.showTags} onChange={(value) => update({ showTags: value })} />
    </>
  )
}

function ImageDetailControls({ item, onUpdateItem }: { item: JournalDraftItem; orientation: JournalPageOrientation; onUpdateItem: JournalItemDetailPanelProps['onUpdateItem'] }) {
  const { t } = useI18n()
  const style = getDraftImageItemStyle(item)
  function update(change: Partial<ImageItemStyle>) { updateStylePayload(item, { imageStyle: { ...style, ...change } }, onUpdateItem) }
  return (
    <>
      <SelectField label={t('journalCreate.detail.imageFit')} value={style.fit} options={[{ value: 'contain', label: 'Contain' }, { value: 'cover', label: 'Cover' }]} onChange={(value) => update({ fit: value as ImageItemStyle['fit'] })} />
      <SelectField label={t('journalCreate.detail.frame')} value={style.frame} options={[{ value: 'none', label: 'None' }, { value: 'simple', label: 'Simple' }, { value: 'paper', label: 'Paper' }, { value: 'polaroid', label: 'Polaroid' }]} onChange={(value) => update({ frame: value as ImageItemStyle['frame'] })} />
      <RangeField label={t('journalCreate.detail.borderWidth')} value={style.borderWidth} min={0} max={12} step={1} onChange={(value) => update({ borderWidth: value })} />
      <ColorField label={t('journalCreate.detail.borderColor')} value={style.borderColor} onChange={(value) => update({ borderColor: value })} />
      <RangeField label={t('journalCreate.detail.radius')} value={style.radius} min={0} max={32} step={1} onChange={(value) => update({ radius: value })} />
      <RangeField label={t('journalCreate.detail.shadow')} value={style.shadow} min={0} max={40} step={1} onChange={(value) => update({ shadow: value })} />
      <ColorField label={t('journalCreate.detail.backgroundColor')} value={style.backgroundColor} onChange={(value) => update({ backgroundColor: value })} />
    </>
  )
}

function MaterialDetailControls({ item, onUpdateItem }: { item: JournalDraftItem; orientation: JournalPageOrientation; onUpdateItem: JournalItemDetailPanelProps['onUpdateItem'] }) {
  const { t } = useI18n()
  const material = getJournalMaterialDefinition(item.materialId)
  const style = getMaterialStylePayload(item.stylePayload, item.materialId)
  const isTape = material?.kind === 'tape'
  const isSticker = material?.kind === 'sticker'
  const isPaper = material?.kind === 'paper'
  const noteCardRaw = (() => {
    const parsed = safeJsonParse<Record<string, unknown>>(item.stylePayload || '{}', {}, isRecord)
    return isRecord(parsed.noteCard) ? parsed.noteCard : null
  })()
  function update(change: Record<string, unknown>) { updateStylePayload(item, { ...style, ...change }, onUpdateItem) }
  function updateText(key: 'title' | 'body', value: string) {
    update({ noteCard: { ...(noteCardRaw || {}), [key === 'title' ? 'titleText' : 'bodyText']: value } })
  }
  function updateNoteCard(key: string, value: unknown) {
    update({ noteCard: { ...(noteCardRaw || {}), [key]: value } })
  }
  return (
    <>
      {isTape && <SelectField label={t('journalInspector.tapeStyle')} value={asString(style.tapeStyle) || 'washi'} options={[
        { value: 'washi', label: t('journalInspector.tape.washi') },
        { value: 'grid', label: t('journalInspector.tape.grid') },
        { value: 'dots', label: t('journalInspector.tape.dots') },
        { value: 'stripe', label: t('journalInspector.tape.stripe') },
        { value: 'torn', label: t('journalInspector.tape.torn') },
      ]} onChange={(value) => update({ tapeStyle: value })} />}
      {isPaper && (
        <>
          <TextField label={t('journalCreate.detail.paperTitle')} value={noteCardRaw ? asString(noteCardRaw.titleText) || '' : ''} onChange={(value) => updateText('title', value)} />
          <TextAreaField label={t('journalCreate.detail.paperBody')} value={noteCardRaw ? asString(noteCardRaw.bodyText) || '' : ''} rows={4} onChange={(value) => updateText('body', value)} />
          <SelectField label={t('journalCreate.detail.fontFamily')} value={asString(noteCardRaw?.fontFamily) || 'casual'} options={FONT_OPTIONS} onChange={(value) => updateNoteCard('fontFamily', value)} />
          <RangeField label={t('journalCreate.detail.fontSize')} value={asNumber(noteCardRaw?.fontSize, 13)} min={9} max={26} step={1} onChange={(value) => updateNoteCard('fontSize', value)} />
          <RangeField label={t('journalCreate.detail.fontWeight')} value={asNumber(noteCardRaw?.fontWeight, 400)} min={300} max={800} step={100} onChange={(value) => updateNoteCard('fontWeight', value)} />
          <RangeField label={t('journalCreate.detail.lineHeight')} value={asNumber(noteCardRaw?.lineHeight, 1.5)} min={1.1} max={1.9} step={0.05} onChange={(value) => updateNoteCard('lineHeight', value)} />
          <ColorField label={t('journalCreate.detail.textColor')} value={asString(noteCardRaw?.textColor) || '#5a4a3f'} onChange={(value) => updateNoteCard('textColor', value)} />
        </>
      )}
      <SwatchField label={t('journalInspector.color')} value={asString(style.color) || '#d9c4ff'} colors={isTape ? TAPE_COLORS : isSticker ? STICKER_COLORS : PAPER_COLORS} onChange={(value) => update({ color: value })} />
      {isSticker && (
        <>
          <ToggleField label={t('journalCreate.detail.outline')} checked={style.outline === true} onChange={(value) => update({ outline: value })} />
          <ToggleField label={t('journalCreate.detail.backing')} checked={style.backing === true} onChange={(value) => update({ backing: value })} />
          <SelectField label={t('journalCreate.detail.backingShape')} value={asString(style.backingShape) || 'circle'} options={[{ value: 'circle', label: 'Circle' }, { value: 'square', label: 'Square' }]} onChange={(value) => update({ backingShape: value })} />
        </>
      )}
      <RangeField label={t('journalCreate.glassStrength')} value={asNumber(style.glassStrength, 0)} min={0} max={100} step={5} onChange={(value) => update({ glassStrength: value })} />
    </>
  )
}

function LayoutNumberControls({ item, orientation, onUpdateItem }: { item: JournalDraftItem; orientation: JournalPageOrientation; onUpdateItem: JournalItemDetailPanelProps['onUpdateItem'] }) {
  const { t } = useI18n()
  const limits = getDraftSizeLimits(item, orientation)
  function update(change: Partial<JournalLayoutInput>) {
    const resized = change.width !== undefined || change.height !== undefined ? resizeDraftItem(item, change, orientation) : item
    onUpdateItem(item.draftId, { ...getItemLayout(resized), ...(change.rotation !== undefined ? { rotation: change.rotation } : {}), ...(change.x !== undefined ? { x: change.x } : {}), ...(change.y !== undefined ? { y: change.y } : {}) })
  }
  return <>
    <ToggleField label={t('journalEdit.aspect')} checked={isAspectLocked(item)} onChange={aspectLocked => updateStylePayload(item, { aspectLocked }, onUpdateItem)} />
    <div className="grid grid-cols-2 gap-2">
      <NumberField label={t('journalInspector.width')} value={item.width} min={limits.minWidth} max={limits.maxWidth} onChange={width => update({ width })} />
      <NumberField label={t('journalInspector.height')} value={item.height} min={limits.minHeight} max={limits.maxHeight} onChange={height => update({ height })} />
      <NumberField label="X" value={item.x} onChange={x => update({ x })} />
      <NumberField label="Y" value={item.y} onChange={y => update({ y })} />
      <NumberField label={t('journalInspector.rotation')} value={item.rotation} onChange={rotation => update({ rotation })} />
    </div>
  </>
}

function updateStylePayload(item: JournalDraftItem, change: Record<string, unknown>, onUpdateItem: JournalItemDetailPanelProps['onUpdateItem']) {
  onUpdateItem(item.draftId, { ...getItemLayout(item), stylePayload: patchStylePayload(item.stylePayload, change) })
}

function getDetailTitle(item: JournalDraftItem, note: Note | undefined, illustration: Illustration | undefined, t: ReturnType<typeof useI18n>['t']) {
  if (readTicket(item.stylePayload)) return t('ticket.name')
  if (item.itemType === 'note') return note?.title || t('journalEditor.addNote')
  if (item.itemType === 'illustration') return illustration?.title || illustration?.original_filename || t('journalEditor.addIllustration')
  const material = getJournalMaterialDefinition(item.materialId)
  return material ? (material.displayName || t(material.nameKey)) : t('journalEditor.addMaterials')
}

function TextField({ label, value, onChange, list }: { list?: string; label: string; value: string; onChange: (value: string) => void }) {
  return <label className="grid gap-1.5 text-xs font-semibold text-text-muted">{label}<input list={list} value={value} onChange={(event) => onChange(event.target.value)} className={detailInputClass} /></label>
}

function TextAreaField({ label, value, rows, onChange }: { label: string; value: string; rows: number; onChange: (value: string) => void }) {
  return <label className="grid gap-1.5 text-xs font-semibold text-text-muted">{label}<textarea value={value} rows={rows} onChange={(event) => onChange(event.target.value)} className={`${detailInputClass} resize-none`} /></label>
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="grid gap-1.5 text-xs font-semibold text-text-muted">{label}<input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="color-input h-9 w-full rounded-[10px] ring-1 ring-border-color" /></label>
}

function RangeField({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const percent = Math.round(((value - min) / (max - min || 1)) * 100)
  return (
    <label className="grid gap-1.5 text-xs font-semibold text-text-muted">
      <span className="flex justify-between gap-2"><span>{label}</span><span>{value}</span></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="journal-range"
        style={{ '--range-fill': `linear-gradient(90deg, var(--color-accent) ${percent}%, color-mix(in srgb, var(--color-text-primary) 14%, transparent) ${percent}%)` } as React.CSSProperties}
      />
    </label>
  )
}

function ToggleField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-3 py-0.5 text-xs font-semibold text-text-secondary">{label}<input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" /></label>
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <label className="grid gap-1.5 text-xs font-semibold text-text-muted">{label}<select value={value} onChange={(event) => onChange(event.target.value)} className={detailInputClass}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
}

function SwatchField({ label, value, colors, onChange }: { label: string; value: string; colors: string[]; onChange: (value: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {colors.map((color) => <button key={color} type="button" onClick={() => onChange(color)} className={clsx('h-8 w-8 rounded-full border shadow-sm transition-transform hover:scale-105', value === color ? 'border-accent ring-2 ring-accent-soft' : 'border-border-color')} style={{ backgroundColor: color }} title={color} />)}
      </div>
    </div>
  )
}

const FONT_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'serif', label: 'Serif' },
  { value: 'sans', label: 'Sans' },
  { value: 'mono', label: 'Mono' },
  { value: 'casual', label: 'Casual' },
]
const TAPE_COLORS = ['#d9c4ff', '#f6b8d2', '#b8ddff', '#f8dfa0', '#b8ead8', '#f0c9ad']
const STICKER_COLORS = ['#ef6f9f', '#f0b84a', '#7ab7e8', '#e58fbd', '#8a83d6', '#688ea8', '#7d86d9', '#6f9fc0', '#9a7fd4', '#f2a2c0', '#dfb75c', '#df7f4a', '#8fbfdc', '#e08bb0', '#8d97cf', '#64a8cc', '#ad8cd8', '#d3a6b8', '#a89a86']
const PAPER_COLORS = ['#fff1f5', '#eef6ff', '#fff7d6', '#f3f0ff', '#edf7ed', '#fffdf8']
const detailInputClass = 'min-w-0 rounded-xl border border-border-color bg-transparent px-3 py-2 text-sm text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent-soft'
