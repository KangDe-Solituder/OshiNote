import { describe, expect, it, vi } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS } from '../../database/migrations'
import { bookCsv, emptyBook, formatTime, mergeBooks, parseBook, parseTime, playbackUrl, type Songbook } from './songbook'
import { orderedSongs, sheetLayout, songLines } from './posterLayout'
import { loadSongbook, saveSongbook } from './songbookService'

const db = new DatabaseSync(':memory:')
vi.mock('../../database', () => ({ getDb: async () => ({
  select: async (sql: string, params: string[]) => db.prepare(sql).all(...params),
  execute: async (sql: string, params: string[]) => ({ rowsAffected: db.prepare(sql).run(...params).changes }),
}) }))

const sample: Songbook = { version: 1, songs: [
  { id: 'a', title: '同名', artist: 'A', review: false },
  { id: 'b', title: '同名', artist: 'B', review: true },
], shows: [{ id:'1', title:'Live', url:'https://www.youtube.com/watch?v=abcd&t=5s', date:'', source:'', comment:'abc', memo:'',
  tracks: [{ songId:'a', seconds:0 }, { songId:'b', seconds:null }, { songId:'a', seconds:12615 }] }] }

describe('songbooks', () => {
  it('handles absent times, hour-long streams, and comment links separately', () => {
    expect(parseTime('')).toBeNull()
    expect(parseTime('05:13')).toBe(313)
    expect(parseTime('03:30:15')).toBe(12615)
    expect(formatTime(12615)).toBe('03:30:15')
    expect(parseTime('1:67:00')).toBeNaN()
    expect(playbackUrl(sample.shows[0],0)).toContain('&t=0s')
    expect(playbackUrl(sample.shows[0],null,true)).toBe('https://www.youtube.com/watch?v=abcd&lc=abc')
  })
  it('retains different artists, repeated performances and local edits on re-import', () => {
    const book = mergeBooks({ ...emptyBook, songs:[{...sample.songs[0], id:'local'}] },sample)
    expect(book.songs).toHaveLength(2)
    expect(book.shows[0].tracks.map(p=>p.songId)).toEqual(['local','b','local'])
    expect(mergeBooks(book,sample)).toEqual(book)
    const edited = structuredClone(sample)
    edited.songs[1].title = 'Changed'
    expect(mergeBooks(edited,sample)).toEqual(edited)
  })
  it('rejects invalid references and unsafe links, escapes CSV values', () => {
    expect(() => parseBook(JSON.stringify({...sample,songs:[]}))).toThrow()
    expect(() => parseBook(JSON.stringify(sample).replace(sample.shows[0].url,'javascript:alert(1)'))).toThrow()
    expect(bookCsv({ ...sample, songs:[{...sample.songs[0], title:'=1+1'}] })).toContain("'=1+1")
  })
  it('is atomic and scoped by oshi in SQLite, and detects concurrent changes', async () => {
    db.exec(MIGRATIONS[0])
    db.exec(MIGRATIONS.find(sql=>sql.includes('CREATE TABLE IF NOT EXISTS songbooks'))!)
    db.exec("INSERT INTO oshis (id,name) VALUES ('1','a'),('2','b')")
    const first = await saveSongbook('1',sample,null)
    expect((await loadSongbook('1')).book).toEqual(sample)
    expect((await loadSongbook('2')).book).toEqual(emptyBook)
    await expect(saveSongbook('1',emptyBook,null)).rejects.toThrow()
    await saveSongbook('1',emptyBook,first.revision)
    await expect(saveSongbook('1',sample,first.revision)).rejects.toThrow()
    db.exec("DELETE FROM oshis WHERE id='1'")
    expect((await loadSongbook('1')).revision).toBeNull()
  })
})

describe('sakura posters', () => {
  it('keeps all 162 songs on the poster and distributes the reading edition over two sheets', () => {
    expect(sheetLayout(162, 'poster', 0)).toEqual({ pages: 1, ranges: [
      { start: 0, end: 54 }, { start: 54, end: 108 }, { start: 108, end: 162 },
    ] })
    expect(sheetLayout(162, 'reading', 1).pages).toBe(2)
    for (const mode of ['reading', 'poster'] as const) {
      for (const count of [1, 2, 80, 82, 83, 162, 163, 333]) {
        let index = 0
        const { pages } = sheetLayout(count, mode, 0)
        for (let p = 0; p < pages; p++) {
          for (const range of sheetLayout(count, mode, p).ranges) {
            expect(range.start).toBe(index)
            expect(range.end - index).toBeLessThanOrEqual(mode === 'poster' ? 54 : 41)
            index = range.end
          }
        }
        expect(index).toBe(count)
      }
    }
  })
  it('keeps new artists and long titles without altering library order', () => {
    const source = [...sample.songs, { id: 'c', artist: '', title: '🌸'.repeat(34), review: true }]
    expect(orderedSongs(source, ['B']).map(s => s.id)).toEqual(['b','a','c'])
    expect(source[0].id).toBe('a')
    const lines = songLines(source[2], 9, text => Array.from(text).length)
    expect(lines.map(l => l.title).join('')).toBe(source[2].title)
    expect(lines.at(-1)?.artist).toBe('要確認')
  })
})
