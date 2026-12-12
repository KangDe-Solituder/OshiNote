import { DatabaseSync } from 'node:sqlite'
import { expect, it, vi } from 'vitest'
import { MIGRATIONS } from '../../database/migrations'
import { getDb } from '../../database'
import { fetchRecentNotesByOshi } from '../notes/noteService'
import { fetchHomeOverview, RECENT_LIMIT } from './homeOverview'

vi.mock('../../database', () => ({ getDb: vi.fn() }))

it('shows recent edits, including unassigned notes and loose pages, without loading full content', async () => {
  const db = new DatabaseSync(':memory:')
  try {
    for (const sql of MIGRATIONS) {
      if (/^CREATE TABLE IF NOT EXISTS (oshis|archives|notes|illustrations|journal_books|journal_pages) \(/.test(sql)) db.exec(sql)
    }
    vi.mocked(getDb).mockResolvedValue({
      select: async (query: string, args: (string | number)[] = []) => db.prepare(query).all(...args),
    } as Awaited<ReturnType<typeof getDb>>)
    expect(await fetchHomeOverview()).toEqual({
      oshis: 0, notes: 0, illustrations: 0, tags: 0, recentNotes: [], recentPages: [],
    })
    db.exec(`
      INSERT INTO oshis(id, name) VALUES ('o', 'Aster');
      INSERT INTO illustrations(id,original_path,archived) VALUES ('a','a',0), ('b','b',1);
      INSERT INTO notes(id,oshi_id,created_at,updated_at,tags) VALUES
        ('a',NULL,'2026-01-01','2026-04-01','["live"]'),
        ('b','o','2026-03-01','2026-03-01','["live"]'),
        ('c',NULL,'2026-02-01','2026-02-01','[]'),
        ('d',NULL,'2026-01-01','2026-01-01','[]');
      INSERT INTO journal_books(id,oshi_id,title) VALUES ('book','o','Winter');
      INSERT INTO journal_pages(id,book_id,oshi_id,standalone,updated_at) VALUES
        ('p1','book','o',0,'2026-01-01'), ('p2',NULL,'o',1,'2026-02-01');
    `)
    db.prepare("UPDATE notes SET plain_text = ? WHERE id = 'a'").run('星'.repeat(200))
    const result = await fetchHomeOverview()
    expect(result).toMatchObject({ oshis: 1, notes: 4, illustrations: 1, tags: 1 })
    expect(result.recentNotes).toMatchObject([
      { id: 'a', oshi_name: null, excerpt: '星'.repeat(120) },
      { id: 'b', oshi_name: 'Aster' }, { id: 'c' }, { id: 'd' },
    ])
    expect(result.recentNotes[0]).not.toHaveProperty('content')
    db.prepare("UPDATE notes SET plain_text = ? WHERE id = 'b'").run('星'.repeat(250))
    const previews = await fetchRecentNotesByOshi('o', 8)
    expect(previews).toMatchObject([{ id: 'b', plain_text: '星'.repeat(180) }])
    expect(previews[0]).not.toHaveProperty('content')
    expect(result.recentPages).toMatchObject([{ id: 'p2', book_title: null }, { id: 'p1', book_title: 'Winter' }])
    for (let i = 0; i < RECENT_LIMIT; i++) {
      db.prepare('INSERT INTO notes(id) VALUES (?)').run(String(i))
      db.prepare("INSERT INTO journal_pages(id,oshi_id) VALUES (?,'o')").run(String(i))
    }
    const full = await fetchHomeOverview()
    expect(full.recentNotes).toHaveLength(RECENT_LIMIT)
    expect(full.recentPages).toHaveLength(RECENT_LIMIT)
  } finally {
    db.close()
  }
})
