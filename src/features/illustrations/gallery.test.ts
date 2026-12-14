import { describe, expect, it } from 'vitest'
import type { Illustration } from '../../types'
import { filterIllustrations, galleryLayout, galleryTags, masonryHeight, scopeIllustrations } from './gallery'
import { calculateMasonryLayout, masonryWindow } from '../../components/ui/masonryLayoutGeometry'

describe('illustration gallery', () => {
  const rows = [
    { oshi_id: 'one', category: 'official', tags: ['a', 'a', 'b'], artist: 'Test', favorite: true },
    { oshi_id: 'one', category: 'official', tags: ['a'] },
    { oshi_id: 'one', category: 'fanart', tags: ['a', 'bc'], favorite: true },
    { oshi_id: 'two', category: 'official', tags: ['c'] },
    { oshi_id: null, category: 'fanart', tags: ['d'] },
  ] as Illustration[]

  it('counts each tag once per image in the chosen scope, before filtering', () => {
    expect(galleryTags(scopeIllustrations(rows, 'one', 'official'))).toEqual([
      { tag: 'a', count: 2 }, { tag: 'b', count: 1 },
    ])
    expect(scopeIllustrations(rows, 'one', 'fanart', true)).toEqual([rows[2]])
    expect(scopeIllustrations(rows, '__none')).toEqual([rows[4]])
    expect(scopeIllustrations(rows, '', undefined, true)).toEqual([rows[0], rows[2]])
  })

  it('intersects exact tags and preserves text search', () => {
    expect(filterIllustrations(rows, ['a', 'b'], '')).toEqual([rows[0]])
    expect(filterIllustrations(rows, ['a'], ' TEST ')).toEqual([rows[0]])
    expect(filterIllustrations(rows, ['a'], 'c')).toEqual([rows[2]])
    expect(filterIllustrations(rows, ['b', 'c'], '')).toEqual([])
    expect(filterIllustrations(rows, [], '')).toEqual(rows)
  })

  it.each(['grid', 'list'] as const)('fits complete %s rows across window and font sizes', mode => {
    for (const rem of [14, 16, 18]) {
      for (const [width, height] of [[480, 280], [875, 330], [1190, 540], [1560, 900], [2200, 1200], [3400, 1860]]) {
        const { size, columns, rowHeight, itemWidth, gap } = galleryLayout(width, height, rem, mode)
        const n = size / columns
        expect(n).toBeGreaterThanOrEqual(1)
        expect(n * rowHeight + (n - 1) * gap).toBeLessThanOrEqual(height)
        expect(columns * itemWidth + (columns - 1) * gap).toBeCloseTo(width)
        if (mode === 'list') expect(columns).toBe(1)
      }
      expect(galleryLayout(2200, 1200, rem, mode).size).toBeGreaterThan(galleryLayout(900, 500, rem, mode).size)
    }
  })

  it('uses the original aspect ratio or a 4:3 fallback without reading files', () => {
    const layout = galleryLayout(320, 700, 16, 'masonry')
    expect(masonryHeight({ width: 320, height: 640 }, layout)).toBe(layout.caption + 636)
    expect(masonryHeight({ width: 0, height: null }, layout)).toBe(layout.caption + 239)
  })

  it('keeps long images crossing the viewport and drops distant items', () => {
    const heights = [1600, ...Array(100).fill(100)]
    const { positions } = calculateMasonryLayout(heights, 2, 200, 10)
    expect(masonryWindow(positions, heights, 550, 760)).toEqual([0, 6, 7])
    expect(masonryWindow(positions, heights, 2200, 2600)).not.toContain(0)
  })
})
