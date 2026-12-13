import { getDb } from '../../database'
import { emptyBook, parseBook, type Songbook } from './songbook'

export async function loadSongbook(oshiId: string) {
  const db = await getDb()
  const [row] = await db.select<{ payload: string }[]>('SELECT payload FROM songbooks WHERE id = ?', [oshiId])
  return { book: row ? parseBook(row.payload) : emptyBook, revision: row?.payload ?? null }
}

// A song edit and all references to it are committed in one SQLite statement.
// Don't overwrite changes made while this page was open (e.g. a sync).
export async function saveSongbook(oshiId: string, book: Songbook, revision: string | null) {
  const payload = JSON.stringify(book)
  parseBook(payload)
  const db = await getDb()
  const result = revision === null
    ? await db.execute('INSERT INTO songbooks (id, payload) VALUES (?, ?) ON CONFLICT(id) DO NOTHING', [oshiId, payload])
    : await db.execute('UPDATE songbooks SET payload = ? WHERE id = ? AND payload = ?', [payload, oshiId, revision])
  if (result.rowsAffected !== 1) throw new Error('Songbook changed')
  return { book, revision: payload }
}
