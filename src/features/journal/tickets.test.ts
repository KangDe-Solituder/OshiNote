import { DatabaseSync } from 'node:sqlite'
import type Database from '@tauri-apps/plugin-sql'
import * as database from '../../database'
import { MIGRATIONS } from '../../database/migrations'
import { journalItemToDraftItem } from './journalDraftAdapters'
import { createJournalPageFromDraft, fetchJournalItems } from './journalService'
import { describe, expect, it, vi } from 'vitest'
import { arrangeTickets, createTicket, patchTicket, readTicket, ticketSticker } from './tickets'
import { JOURNAL_MATERIALS } from './journalMaterials'
import { captureJournalLayout } from './journalReusableLayouts'
import { prepareBoard, weekEntries } from './ticketWeek'
import type { OshiSchedule } from '../../types'

const entry = { title:'Live', body:'excerpt', date:'2026-12-12 22:00', platform:'YT' }
describe('ticket boards', () => {
  it('keeps all four corners on the page, stages overflow and does not invent empty days', () => {
    for (let n=0; n<=12; n++) {
      const items = arrangeTickets(Array.from({ length:n },()=>entry))
      expect(items).toHaveLength(n)
      expect(items.filter(i=>i.staged)).toHaveLength(Math.max(0,n-8))
      for (const item of items.filter(i=>!i.staged)) {
        const sin = Math.abs(Math.sin(item.rotation*Math.PI/180))
        expect(item.x-item.height*sin/2).toBeGreaterThan(0)
        expect(item.y-item.width*sin/2).toBeGreaterThan(0)
        expect(item.x+item.width+item.height*sin/2).toBeLessThan(980)
        expect(item.y+item.height+item.width*sin/2).toBeLessThan(700)
      }
    }
  })
  it('keeps styling but removes personal content when reusing a board', () => {
    const item = patchTicket(createTicket(entry), { image:'media/journal/a.png', tone:4, sticker:'flower' })
    expect(readTicket(item.stylePayload)?.style.image).toBe('media/journal/a.png')
    const tpl = captureJournalLayout({ oshiId:'a', title:'', background:'grid', description:'', dateLabel:'', orientation:'landscape', items:[item], stamp:null },'test','test')
    const ticket = readTicket(JSON.stringify(tpl.decorations[0].styleOverrides))
    expect(ticket).toMatchObject({title:'', body:'', style:{tone:4, sticker:'flower', image:'', date:'', platform:''}})
    expect(readTicket(patchTicket(item,{image:'media/../../secret.png'}).stylePayload)?.style.image).toBe('')
  })
  it('defaults to a transparent sticker and only accepts solid hex backgrounds', () => {
    const item = createTicket(entry)
    const background = (card: typeof item) => readTicket(card.stylePayload)?.style.stickerBackground
    expect(background(item)).toBeUndefined()
    const colored = patchTicket(item, { stickerBackground: '#feD123' })
    expect(background(patchTicket(colored, { tone: 2 }))).toBe('#feD123')
    expect(background(patchTicket(colored, { stickerBackground: undefined }))).toBeUndefined()
    expect(background(patchTicket(item, { stickerBackground: 'url(a)' }))).toBeUndefined()
  })
  it('keeps all library stickers, including managed uploads, and supports removal', () => {
    const item = createTicket(entry)
    const builtin = JOURNAL_MATERIALS.filter(m => m.kind === 'sticker')
    expect(builtin.length).toBeGreaterThan(15)
    for (const material of builtin) {
      const asset = ticketSticker(material)!
      expect(asset.icon).toBe(material.defaultStyle.icon)
      const changed = patchTicket(item, { stickerAsset: asset })
      expect(readTicket(changed.stylePayload)?.style.stickerAsset).toEqual(asset)
      const cleared = patchTicket(changed, { sticker: 'none', stickerAsset: undefined })
      expect(readTicket(cleared.stylePayload)?.style.sticker).toBe('none')
    }
    const imagePath = 'media/resources/01234567-1234-4321-8888-123456789abc.png'
    const upload = { ...builtin[0], defaultStyle: {}, imagePath, resourceVersionId: 'v2' }
    const changed = patchTicket(item, { stickerAsset: ticketSticker(upload) })
    expect(readTicket(changed.stylePayload)?.style.stickerAsset).toMatchObject({ imagePath, resourceVersionId: 'v2' })
    expect(ticketSticker({ ...upload, imagePath: 'media/resources/../secret.png' })).toBeUndefined()
  })
  it('round-trips a ticket board through the journal service and the saved page renderer adapter', async () => {
    const db = new DatabaseSync(':memory:')
    const connection = {
      select: async (sql: string, args: never[] = []) => db.prepare(sql).all(...args),
      execute: async (sql: string, args: never[] = []) => db.prepare(sql).run(...args),
    } as unknown as Database
    const mock = vi.spyOn(database, 'getDb').mockResolvedValue(connection)
    try {
      for (const sql of MIGRATIONS) if (sql.startsWith('CREATE TABLE IF NOT EXISTS')) db.exec(sql)
      db.exec(`ALTER TABLE journal_items ADD COLUMN staged INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE journal_items ADD COLUMN journal_image_id TEXT;
        CREATE TABLE journal_images (id TEXT PRIMARY KEY, oshi_id TEXT, file_path TEXT, original_filename TEXT,
          mime_type TEXT, file_size INTEGER, width INTEGER, height INTEGER, created_at TEXT);
        INSERT INTO oshis(id, name) VALUES ('a', 'test');`)
      const board = prepareBoard('a', 'Live', '', [{ ...entry, setlist: true, body: '01 A\\n02 B' }])
      board.items[0] = patchTicket(board.items[0], { image: 'media/journal/a.png', stickerBackground: '#ffeedd', stickerAsset: ticketSticker(JOURNAL_MATERIALS.find(m => m.id === 'maple-leaf')!) })
      const page = await createJournalPageFromDraft({ ...board, description: '', stamp: null })
      expect(page.date_label).toBe('')
      const saved = (await fetchJournalItems(page.id)).flatMap(journalItemToDraftItem)
      expect(saved).toHaveLength(1)
      expect(readTicket(saved[0].stylePayload)).toEqual(readTicket(board.items[0].stylePayload))
    } finally {
      mock.mockRestore()
      db.close()
    }
  })
  it('combines notes and completed occurrences without duplicating a linked note', () => {
    const date='2026-12-12'
    const schedule: OshiSchedule = { id:'s',oshi_id:'a',title:'A',archive_id:'a',kind:'once',weekday:null,date,time:null,status:'done',note_id:'n',created_at:date,updated_at:date }
    const result = weekEntries([{ id:'n',title:'note',archive_id:'a',source_url:'',created_at:date,plain_text:'body' }],
      [schedule,{...schedule,id:'b',title:'B',note_id:null},{...schedule,id:'c',title:'C',note_id:null,status:'cancelled'}],[],new Map([['a','YT']]),date,date)
    expect(result.map(t=>t.title)).toEqual(['note','B'])
    expect(result[0].platform).toBe('YT')
  })
})
