import { describe, expect, it } from 'vitest'
import type { JournalItemWithNote } from '../../types'
import { applyJournalPageTemplate, getJournalPageTemplateDefinition } from './journalPageTemplates'
import { journalItemToDraftItem } from './journalDraftAdapters'
import { captureJournalLayout } from './journalReusableLayouts'
import { patchStylePayload } from './journalItemStyles'
import { bindHeading, currentWeekLabel, readBlock, reportTemplateId } from './ticketReport'
import { patchTicket, readTicket } from './tickets'
import { prepareBoard } from './ticketWeek'

describe('weekly ticket pages', () => {
  it.each(['2', '3', '4', '5', '6', '7', '7-finale'])('keeps all blocks in bounds and separate for %s', variant => {
    const id = 'weekly-tickets-' + variant
    const { items, background, orientation } = applyJournalPageTemplate(id, [])
    expect(background).toBe('ticket-grid')
    expect(orientation).toBe('landscape')
    expect(reportTemplateId(items)).toBe(id)
    expect(items.filter(item => readTicket(item.stylePayload))).toHaveLength(parseInt(variant))
    expect(items.flatMap(item => readBlock(item.stylePayload)?.kind ?? [])).toEqual(['heading', 'message'])
    for (const [index, a] of items.entries()) {
      expect(a.x >= 18 && a.y >= 18 && a.x + a.width <= 962 && a.y + a.height <= 682).toBe(true)
      for (const b of items.slice(index + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
      }
    }
  })

  it('keeps extra passes on the board and restores them and their custom colors', () => {
    const entries = Array.from({ length: 7 }, (_, i) => ({ title: 'Session ' + i, body: 'Reflection ' + i, date: '2026-12-09', platform: 'Live' }))
    const { items } = prepareBoard('oshi', 'Week', '12/07', entries)
    items[1] = patchTicket(items[1], { tone: 3 })
    const smaller = applyJournalPageTemplate('weekly-tickets-2', items).items
    expect(smaller.filter(item => item.staged)).toHaveLength(5)
    const restored = applyJournalPageTemplate('weekly-tickets-7-finale', smaller).items
    expect(restored.some(item => item.staged)).toBe(false)
    const passes = restored.filter(item => readTicket(item.stylePayload))
    expect(passes.map(item => readTicket(item.stylePayload)?.title)).toEqual(entries.map(row => row.title))
    expect(readTicket(passes[0].stylePayload)?.style.tone).toBe(3)
    expect(passes[6].width).toBeGreaterThan(2 * passes[0].width)
  })

  it('restores a single populated final ticket to its own slot after reducing the count', () => {
    const { items } = applyJournalPageTemplate('weekly-tickets-7', [])
    items[7] = patchTicket(items[7], { platform: 'Last' })
    const two = applyJournalPageTemplate('weekly-tickets-2', items).items
    expect(two.filter(item => item.staged)).toHaveLength(1)
    const restored = applyJournalPageTemplate('weekly-tickets-7', two).items
    expect(readTicket(restored[7].stylePayload)?.style).toMatchObject({ serial: '007', platform: 'Last' })
  })

  it('round-trips overrides, keeps other fields linked and clears personal data on reuse', () => {
    const items = applyJournalPageTemplate('weekly-tickets-4', []).items
    items.forEach(item => {
      const block = readBlock(item.stylePayload)
      if (!block) return
      const fields = block.kind === 'heading' ? { date: 'Custom date' } : { photo: 'media/journal/week.jpg', closing: 'See you!' }
      item.stylePayload = patchStylePayload(item.stylePayload, { weeklyBlock: { ...block, ...fields } })
    })
    const saved = bindHeading(items, 'Week one', 'Monday', 'Artist')
    const reopened = saved.flatMap(item => journalItemToDraftItem({
      id: item.draftId, item_type: 'material', material_id: item.materialId, style_payload: item.stylePayload,
      x: item.x, y: item.y, width: item.width, height: item.height, rotation: 0, z_index: item.zIndex,
    } as JournalItemWithNote))
    expect(reportTemplateId(reopened)).toBe('weekly-tickets-4')
    const changed = bindHeading(reopened, 'Week two', 'Friday', 'New artist')
    expect(readBlock(changed[0].stylePayload)).toMatchObject({ date: 'Custom date', autoDate: 'Friday', autoTitle: 'Week two', autoName: 'New artist' })
    expect(readBlock(changed[1].stylePayload)).toMatchObject({ photo: 'media/journal/week.jpg', closing: 'See you!' })
    const template = captureJournalLayout({ items: changed, title: '', dateLabel: '', description: '', orientation: 'landscape', background: 'ticket-grid', oshiId: 'id', stamp: null }, 'custom', 'Custom')
    const json = JSON.stringify(template)
    expect(json).not.toMatch(/week.jpg|See you!|Custom date|New artist|Week two/)
  })

  it('handles cross-year weeks and rejects unsupported counts', () => {
    expect(currentWeekLabel(new Date(2027, 0, 3))).toBe('2026.12.28 – 2027.01.03')
    for (const key of ['1', '8', '4-finale']) expect(getJournalPageTemplateDefinition('weekly-tickets-' + key)).toBeNull()
  })
})
