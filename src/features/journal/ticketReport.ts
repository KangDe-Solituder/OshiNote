import type { JournalDraftItem } from '../../types'
import { isRecord } from '../../utils/safeJson'
import { parseStylePayload, patchStylePayload } from './journalItemStyles'
import type { JournalPageTemplateDefinition } from './journalPageTemplates'
import { readTicket } from './tickets'

export type BlockKind = 'heading' | 'message'
export const reportId = /^weekly-tickets-([2-6]|7(?:-finale)?)$/
export const defaultThanks = '今週も本当に\nありがとう！！'
export const defaultClosing = '来週もよろしく\nお願いしますね〜 ✨'

export function readBlock(payload?: string | null) {
  const { weeklyBlock: value } = parseStylePayload(payload)
  if (!isRecord(value) || (value.kind !== 'heading' && value.kind !== 'message')) return null
  const field = (key: string) => typeof value[key] === 'string' ? value[key] : undefined
  const photo = field('photo') || ''
  return {
    kind: value.kind as BlockKind, template: field('template'),
    title: field('title'), date: field('date'), name: field('name'),
    autoTitle: field('autoTitle'), autoDate: field('autoDate'), autoName: field('autoName'),
    thanks: field('thanks'), closing: field('closing'),
    photo: /^media\/(journal|illustrations)\/[\w/-]+\.[a-z0-9]+$/i.test(photo) ? photo : '',
  }
}

export function createBlock(kind: BlockKind): JournalDraftItem {
  return { draftId: crypto.randomUUID(), itemType: 'material', materialId: 'memo-cream',
    x: 0, y: 0, width: 310, height: 190, rotation: 0, zIndex: 1,
    stylePayload: JSON.stringify({ weeklyBlock: { kind } }) }
}

export function reportTemplateId(items: JournalDraftItem[]) {
  for (const item of items) {
    const id = readBlock(item.stylePayload)?.template
    if (id && reportId.test(id)) return id
  }
  return null
}

// Store resolved page fields as a snapshot for reopening and PNG export.
// User overrides are independent, so editing one field leaves the other two linked.
export function bindHeading(items: JournalDraftItem[], title: string, dateLabel: string, name: string) {
  return items.map(item => {
    const block = readBlock(item.stylePayload)
    if (block?.kind !== 'heading') return item
    return { ...item, stylePayload: patchStylePayload(item.stylePayload, {
      weeklyBlock: { ...block, autoTitle: title.trim(), autoDate: dateLabel.trim(), autoName: name || block.autoName },
    }) }
  })
}

export function weekLabel(start: string, end: string) {
  const until = start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end
  return start.replaceAll('-', '.') + ' – ' + until.replaceAll('-', '.')
}

export function currentWeekLabel(today = new Date()) {
  const date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  const start = date.toISOString().slice(0, 10)
  date.setUTCDate(date.getUTCDate() + 6)
  return weekLabel(start, date.toISOString().slice(0, 10))
}

// Same grid as the 1996 × 1436 mockup. Each token is one cell, repeated tokens span columns.
const palettes: Record<number, number[]> = {
  2: [0, 4], 3: [0, 2, 4], 4: [0, 5, 2, 4], 5: [0, 5, 3, 2, 4],
  6: [0, 1, 5, 3, 2, 4], 7: [0, 1, 5, 1, 3, 2, 4],
}

const patterns: Record<string, string[]> = {
  2: ['H1', '2M'], 3: ['HH', '12', '3M'], 4: ['HM', '12', '34'],
  5: ['HHH', '123', '45M'], 6: ['HHM', '123', '456'],
  7: ['H12', '345', '67M'], '7-finale': ['HHH', '123', '456', '77M'],
}

export function createTicketTemplate(variant: string): JournalPageTemplateDefinition {
  const rows = patterns[variant]
  const count = parseInt(variant, 10)
  const [left, top, bottom, gx, gy, first] = variant === '7-finale' ? [66, 54, 65, 30, 18, 115]
    : count === 2 ? [95, 90, 90, 48, 48, 0]
    : count <= 4 ? [98, 62, 62, 42, 32, 268]
    : count <= 6 ? [66, 72, 72, 30, 42, 312] : [66, 72, 72, 30, 34, 0]
  const cols = rows[0].length
  const width = (1996 - 2 * left - (cols - 1) * gx) / cols
  const height = (1436 - top - bottom - (rows.length - 1) * gy - first) / (rows.length - Number(!!first))
  const id = 'weekly-tickets-' + variant
  const decorations: JournalPageTemplateDefinition['decorations'] = []
  let y = top
  rows.forEach((row, r) => {
    const h = !r && first ? first : height
    for (const cell of new Set(row)) {
      const col = row.indexOf(cell)
      const w = width + (row.lastIndexOf(cell) - col) * (width + gx)
      const n = Number(cell)
      const styleOverrides = n ? {
        weeklyPass: { slot: n, defaultTone: palettes[count][n - 1] }, noteCard: { titleText: '', bodyText: '' },
        ticket: { version: 1, tone: palettes[count][n - 1],
          serial: String(n).padStart(3, '0'), sticker: ['heart', 'flower', 'star', 'music'][(n - 1) % 4] },
      } : { weeklyBlock: { kind: cell === 'H' ? 'heading' : 'message', template: id } }
      decorations.push({ materialId: 'memo-cream', styleOverrides,
        layout: { x: (left + col * (width + gx)) / 1996, y: y / 1436, width: w / 1996, height: h / 1436, rotation: 0, zIndex: decorations.length + 1 } })
    }
    y += h + gy
  })
  return { id, nameKey: 'report.name', descriptionKey: 'report.description',
    preferredOrientation: 'landscape', background: 'ticket-grid', slots: [], decorations }
}

export function hasReportContent(item: JournalDraftItem) {
  const block = readBlock(item.stylePayload)
  if (block) return !!(block.photo || block.thanks || block.closing || block.name || block.title || block.date)
  const pass = readTicket(item.stylePayload)
  return !!pass && !!(pass.body || pass.title || pass.style.image || pass.style.date || pass.style.platform || pass.style.stickerAsset)
}

// A manually chosen color wins over a new layout's default.
function retintPass(prior: JournalDraftItem, slot: JournalDraftItem) {
  const { weeklyPass } = parseStylePayload(prior.stylePayload)
  const next = readTicket(slot.stylePayload)!
  const pass = readTicket(prior.stylePayload)!
  const tone = isRecord(weeklyPass) && pass.style.tone === weeklyPass.defaultTone ? next.style.tone : pass.style.tone
  return patchStylePayload(prior.stylePayload, {
    weeklyPass: parseStylePayload(slot.stylePayload).weeklyPass,
    ticket: { ...pass.style, version: 1, tone },
  })
}

function passSlot(item: JournalDraftItem) {
  const { weeklyPass } = parseStylePayload(item.stylePayload)
  return isRecord(weeklyPass) && typeof weeklyPass.slot === 'number' ? weeklyPass.slot : null
}

export function reflowReport(old: JournalDraftItem[], slots: JournalDraftItem[]) {
  const available = old.filter(item => passSlot(item) || readBlock(item.stylePayload)?.template)
  const used = new Set<JournalDraftItem>()
  const layout = slots.map(slot => {
    const block = readBlock(slot.stylePayload)
    const prior = available.find(item => !used.has(item) && (block
      ? readBlock(item.stylePayload)?.kind === block.kind : passSlot(item) === passSlot(slot) && !!readTicket(item.stylePayload)))
    if (!prior) return slot
    used.add(prior)
    const stylePayload = block ? patchStylePayload(prior.stylePayload, {
      weeklyBlock: { ...readBlock(prior.stylePayload), template: block.template },
    }) : retintPass(prior, slot)
    return { ...prior, ...slot, draftId: prior.draftId, originItemId: prior.originItemId, stylePayload, staged: false }
  })
  for (const item of old) {
    if (used.has(item)) continue
    if (!available.includes(item)) layout.push(item)
    else if (hasReportContent(item) || !item.templateGenerated || item.staged) layout.push({ ...item, staged: true })
  }
  return layout
}
