import { expect, it } from 'vitest'
import { noteLayout } from './useNotePagination'

it('fits complete rows at the large font size and expands with the workspace', () => {
  expect(noteLayout(1892, 917, 18, 'card')).toMatchObject({ columns: 5, size: 25 })
  expect(noteLayout(2028, 917, 18, 'card')).toMatchObject({ columns: 6, size: 30 })
  expect(noteLayout(1440, 917, 18, 'card')).toMatchObject({ columns: 4, size: 20 })
})

it('does not crop a row or add an incomplete column at fractional sizes', () => {
  for (const width of [580, 953, 1440, 1892, 3552]) {
    for (const rem of [14, 16, 18]) {
      for (const height of [203.1, 377.5, 702, 916.75, 1890]) {
        for (const mode of ['card', 'list'] as const) {
          const { columns, gap, size, rowHeight } = noteLayout(width, height, rem, mode)
          const rows = size / columns
          expect(rows).toBeGreaterThanOrEqual(1)
          expect(Number.isInteger(rows)).toBe(true)
          expect(rows * rowHeight + gap * (rows - 1)).toBeLessThanOrEqual(height + 0.001)
          if (mode === 'list') expect(columns).toBe(1)
          else expect(columns * 17.5 * rem + (columns - 1) * gap).toBeLessThanOrEqual(width)
        }
      }
    }
  }
})

it('keeps a scrollable row even for an unusually short or narrow viewport', () => {
  expect(noteLayout(140, 80, 18, 'card')).toMatchObject({ columns: 1, size: 1 })
})
