import { DatabaseSync } from 'node:sqlite'
import type Database from '@tauri-apps/plugin-sql'
import { expect, it, vi } from 'vitest'
import * as database from '../../database'
import { MIGRATIONS } from '../../database/migrations'
import { noteSaveStatements } from './noteSave'
import { fetchNoteById, fetchNoteListByOshi } from './noteService'
import { moveSide, newPart, promotePart, readNoteParts, writeNoteParts } from './noteParts'
import { stageReflections } from '../journal/journalReflections'
import { collectRegionEntry, materializeRegions, paperEntry, readRegionPaper } from '../journal/journalRegionItems'
import { createRegionItem, noteRegionEntry } from '../journal/journalRegions'
import { createJournalPageFromDraft, fetchJournalItems } from '../journal/journalService'
import { journalItemToDraftItem } from '../journal/journalDraftAdapters'

function part(id: string, text: string) {
  return { id, text, json: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text }] }] } }
}
const parts = [part('main', '配信ありがとう'), part('one', '歌声が素敵'), part('two', '次回も楽しみ')]

it('keeps each editor with its document through promotion, reordering and reload', () => {
  const promoted = promotePart(parts, 2)
  expect(promoted[0]).toBe(parts[2])
  expect(moveSide(promoted, 1, -1)).toBe(promoted)
  expect(moveSide(promoted, 0, 1)).toBe(promoted)
  const reordered = moveSide(promoted, 2, -1)
  expect(reordered[1]).toBe(parts[0])
  const saved = writeNoteParts(reordered)
  expect(saved.plain_text).toBe(parts[2].text)
  const loaded = readNoteParts(saved)
  expect(loaded.map(p => p.json)).toEqual(reordered.map(p => p.json))
  expect(new Set(loaded.map(p => p.id)).size).toBe(3)
  expect(writeNoteParts(loaded)).toEqual(saved)
})

it('keeps legacy horizontal rules and recovers plain text if the editor data is missing', () => {
  const content = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }, { type: 'horizontalRule' }, { type: 'paragraph' }] })
  const old = { content, plain_text: '——' }
  expect(writeNoteParts(readNoteParts(old))).toEqual(old)
  expect(readNoteParts({ ...old, content: '{}' })[0].json).toMatchObject({ content: [{ content: [{ text: '——' }] }] })
})

it('swaps main and secondary rich text without losing other parts or nesting metadata', () => {
  const next = promotePart(readNoteParts(writeNoteParts(parts)), 2)
  expect(next.map(p => p.text)).toEqual([parts[2].text, parts[1].text, parts[0].text])
  expect(readNoteParts(writeNoteParts(promotePart(next, 2)))).toEqual(parts)
  expect(writeNoteParts([newPart('main')]).content).not.toContain('reflections')
})

it('saves a searchable note and reopens a journal with its main card and two independent strips', async () => {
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
    const input = { id: 'n', oshi_id: 'a', archive_id: null, title: '歌枠', tags: [], images: [], stamp: null,
      favorite: false, source_url: '', created_at: '2026-12-12 22:00:00', ...writeNoteParts(parts) }
    for (const { query, values } of noteSaveStatements(input)) await connection.execute(query, values)
    const note = (await fetchNoteById('n'))!
    expect(readNoteParts(note)).toEqual(parts)
    const found = await fetchNoteListByOshi('a', { query: '素敵', page: 1, pageSize: 20 })
    expect(found.notes[0].plain_text).toBe(parts[0].text)
    expect(noteRegionEntry(note).text).toBe(parts[0].text)
    const staged = stageReflections([], note, [{ index: 0, text: note.plain_text }, { index: 1, text: '歌声' }, { index: 2, text: parts[2].text }])
    expect(stageReflections(staged, note, [{ index: 0, text: note.plain_text }])).toHaveLength(3)
    let items = materializeRegions([createRegionItem('notes','box'), createRegionItem('strips','strips'), ...staged])
    items = collectRegionEntry(items, 'box', noteRegionEntry(note), staged[0].draftId)
    for (const item of staged.slice(1)) items = collectRegionEntry(items, 'strips', paperEntry(item)!, item.draftId)
    const page = await createJournalPageFromDraft({ oshiId:'a', title:'Weekly', dateLabel:'', description:'', orientation:'landscape', background:'grid', items, stamp:null })
    const saved = (await fetchJournalItems(page.id)).flatMap(journalItemToDraftItem)
    const entries = saved.filter(i => readRegionPaper(i)).map(i => paperEntry(i)!).filter(e => e.text)
    expect(entries.map(e => e.text).sort()).toEqual([note.plain_text, '歌声', parts[2].text].sort())
    expect(entries.every(e => e.date === note.created_at)).toBe(true)
    expect(readNoteParts((await fetchNoteById('n'))!)).toEqual(parts)
  } finally {
    mock.mockRestore()
    db.close()
  }
})
