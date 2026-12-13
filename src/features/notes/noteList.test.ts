import { beforeEach, expect, it, vi } from 'vitest'
import { fetchNoteListByOshi, fetchNotesByOshi, getOshiArchiveNoteCounts } from './noteService'

const select = vi.hoisted(() => vi.fn())
vi.mock('../../database', () => ({ getDb: async () => ({ select }) }))

beforeEach(() => select.mockReset())

it('reads bounded previews but still searches full content', async () => {
  select.mockResolvedValueOnce([{ count: 1 }]).mockResolvedValueOnce([{ id: 'x', tags: '["歌"]', favorite: 1 }])
  const result = await fetchNoteListByOshi('a', { page: 2, pageSize: 25, query: 'song' })
  const [sql, values] = select.mock.calls[1]
  const projection = sql.split('FROM notes')[0]
  expect(projection).toContain('substr(n.plain_text')
  expect(projection).not.toMatch(/n\.\*|n\.content/)
  expect(sql).toContain('n.content LIKE')
  expect(values.slice(-2)).toEqual([25, 25])
  expect(result.notes[0]).toMatchObject({ tags: ['歌'], favorite: true })
})

it('keeps full note content available to the journal', async () => {
  select.mockResolvedValueOnce([{ count: 1 }]).mockResolvedValueOnce([{ content: 'body' }])
  const result = await fetchNotesByOshi('a', { page: 1, pageSize: 200 })
  expect(select.mock.calls[1][0]).toContain('SELECT n.*')
  expect(result.notes[0].content).toBe('body')
})

it('counts unfiled notes and named archives in one read', async () => {
  select.mockResolvedValueOnce([{ archive_id: null, count: 3 }, { archive_id: 'x', count: 4 }])
  expect(await getOshiArchiveNoteCounts('a')).toEqual({ all: 7, unfiled: 3, byArchiveId: { x: 4 } })
  expect(select).toHaveBeenCalledTimes(1)
})
