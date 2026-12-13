import type { JournalMaterialDefinition } from './journalMaterials'
import type { JournalDraftItem } from '../../types'
import { isRecord } from '../../utils/safeJson'
import { parseStylePayload, patchStylePayload } from './journalItemStyles'
import { JOURNAL_PAGE_LANDSCAPE } from './journalLayout'

export const ticketInks = [
  { paper: '#fff4f5', ink: '#843d60', accent: '#d7668c', stub: '#ffd6e1' },
  { paper: '#f1f6ff', ink: '#3c477a', accent: '#7772c7', stub: '#dbdbff' },
  { paper: '#fff7e2', ink: '#804627', accent: '#cf753e', stub: '#ffdfa9' },
  { paper: '#edfcf6', ink: '#215b58', accent: '#408c85', stub: '#c2ece1' },
  { paper: '#302d4b', ink: '#fff0d6', accent: '#eebf7b', stub: '#474062' },
  { paper: '#faf4ff', ink: '#614379', accent: '#a27cce', stub: '#ead6ff' },
]
const ticketIcons = ['music', 'flower', 'heart', 'star', 'none']
export interface TicketContent { title: string; body: string; setlist?: boolean; date: string; platform: string }
// Keep the appearance of a selected sticker independent of future library edits.
export interface TicketSticker {
  id: string
  resourceVersionId?: string
  imagePath?: string
  icon: string
  color: string
  outline: boolean
}

function readSticker(value: unknown): TicketSticker | undefined {
  if (!isRecord(value) || typeof value.id !== 'string') return
  const imagePath = typeof value.imagePath === 'string' ? value.imagePath : undefined
  if (imagePath && !/^media\/resources\/[a-f0-9-]{36}\.(png|jpg|webp|gif)$/i.test(imagePath)) return
  const icon = typeof value.icon === 'string' ? value.icon : ''
  if (!imagePath && !/^[a-z0-9-]+$/i.test(icon)) return
  return {
    id: value.id, icon, imagePath,
    resourceVersionId: typeof value.resourceVersionId === 'string' ? value.resourceVersionId : undefined,
    color: typeof value.color === 'string' ? value.color : '#d9c4ff',
    outline: value.outline === true,
  }
}

export function ticketSticker(material: JournalMaterialDefinition) {
  return readSticker({ ...material.defaultStyle, id: material.id, resourceVersionId: material.resourceVersionId, imagePath: material.imagePath })
}

export interface TicketStyle { stickerBackground?: string; stickerAsset?: TicketSticker; setlist: boolean; tone: number; sticker: string; image: string; serial: string; date: string; platform: string; scale: number }

export function readTicket(payload?: string | null) {
  const { ticket, noteCard } = parseStylePayload(payload)
  if (!isRecord(ticket) || ticket.version !== 1) return null
  const string = (value: unknown) => typeof value === 'string' ? value : ''
  const image = string(ticket.image)
  const stickerAsset = readSticker(ticket.stickerAsset)
  return {
    title: isRecord(noteCard) ? string(noteCard.titleText) : '',
    body: isRecord(noteCard) ? string(noteCard.bodyText) : '',
    style: {
      setlist: ticket.setlist === true,
      tone: typeof ticket.tone === 'number' && ticketInks[ticket.tone] ? ticket.tone : 0,
      stickerAsset,
      stickerBackground: typeof ticket.stickerBackground === 'string' && /^#[0-9a-f]{6}$/i.test(ticket.stickerBackground)
        ? ticket.stickerBackground : undefined,
      sticker: stickerAsset ? stickerAsset.icon || 'image' : ticketIcons.includes(string(ticket.sticker)) ? string(ticket.sticker) : 'music',
      image: /^media\/(journal|illustrations)\/[\w/-]+\.[a-z0-9]+$/i.test(image) ? image : '',
      serial: string(ticket.serial), date: string(ticket.date), platform: string(ticket.platform),
      scale: typeof ticket.scale === 'number' ? Math.max(.6, Math.min(1.6, ticket.scale)) : 1,
    } satisfies TicketStyle,
  }
}

export function patchTicket(item: JournalDraftItem, change: Partial<TicketStyle>) {
  const ticket = readTicket(item.stylePayload)
  if (!ticket) return item
  return { ...item, stylePayload: patchStylePayload(item.stylePayload, { ticket: { version: 1, ...ticket.style, ...change } }) }
}

export function createTicket(content: Partial<TicketContent> = {}, index = 0): JournalDraftItem {
  const ticket = { version: 1, setlist: !!content.setlist, date: content.date || '', platform: content.platform || '', serial: String(index + 1).padStart(3, '0'),
    tone: index % ticketInks.length, sticker: ticketIcons[index % 4], scale: 1 }
  return {
    draftId: crypto.randomUUID(), itemType: 'material', materialId: 'memo-cream',
    x: 0, y: 0, width: 450, height: 200, rotation: -2, zIndex: index + 1,
    stylePayload: JSON.stringify({ ticket, noteCard: { titleText: content.title || '', bodyText: content.body || '' } }),
  }
}

// Fill a landscape page in reading order. Keep excess entries editable on the work board.
export function arrangeTickets(entries: TicketContent[]) {
  const { width, height } = JOURNAL_PAGE_LANDSCAPE
  const count = Math.min(8, entries.length)
  const columns = count < 3 ? 1 : 2
  const rows = Math.ceil(count / columns)
  const w = columns === 1 ? 760 : 430
  const h = Math.min(count === 1 ? (entries[0].setlist ? 470 : 346) : 254, Math.floor((height - 80 - (rows - 1) * 24) / Math.max(1, rows)))
  const y0 = (height - rows * h - (rows - 1) * 24) / 2
  return entries.map((entry, i) => {
    const item = createTicket(entry, i)
    if (i >= count) return { ...item, staged: true }
    const center = columns === 1 || (i === count - 1 && count % 2 === 1)
    return { ...item, width: w, height: h, x: center ? (width - w) / 2 : i % 2 ? 506 : 44,
      y: y0 + Math.floor(i / columns) * (h + 24), rotation: [-1.8, 1.4, 1.2, -1.6][i % 4] }
  })
}
