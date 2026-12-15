import type { Illustration, IllustrationCategory } from '../../types'

export type GalleryMode = 'masonry' | 'grid' | 'list'

export function scopeIllustrations(rows: Illustration[], oshiId: string, category?: IllustrationCategory, favorites = false) {
  return rows.filter(row =>
    (!oshiId || (oshiId === '__none' ? !row.oshi_id : row.oshi_id === oshiId)) &&
    (!category || row.category === category) && (!favorites || row.favorite)
  )
}

export function galleryTags(rows: Illustration[]) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    for (const tag of new Set(row.tags)) {
      if (tag.trim()) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export function filterIllustrations(rows: Illustration[], tags: string[], query: string) {
  const term = query.trim().toLowerCase()
  return rows.filter(row => tags.every(tag => row.tags.includes(tag)) &&
    (!term || [row.title, row.artist, row.owner, row.source_url, row.description, ...row.tags]
      .some(value => value?.toLowerCase().includes(term))))
}

// The viewport excludes the toolbar and pager. In grid mode each axis gets
// its own budget: a wider card must never cost the gallery a row.
export function galleryLayout(width: number, height: number, rem: number, mode: GalleryMode) {
  const list = mode === 'list'
  const masonry = mode === 'masonry'
  const gap = masonry
    ? Math.min(1.25 * rem, Math.max(0.75 * rem, width / 100))
    : (list ? 0.25 : 0.75) * rem
  const minWidth = masonry ? 16 * rem : Math.max(200, 12 * rem)
  const columns = list ? 1 : Math.max(1, Math.floor((width + gap) / (minWidth + gap)))
  const itemWidth = (width - (columns - 1) * gap) / columns
  const caption = 5.5 * rem + 2

  // Paged cards can crop the preview to fit, while list thumbnails stay fixed.
  // Masonry uses the original aspect ratios instead of the paged row height.
  const target = list ? 4.25 * rem : caption + 9.5 * rem
  const capacity = (height + gap) / (target + gap)
  const rows = Math.max(1, list ? Math.floor(capacity) : Math.round(capacity))
  const minHeight = list ? target : caption + 5 * rem
  const maxHeight = list ? target * 1.2 : 20 * rem
  const rowHeight = Math.floor(Math.max(minHeight, Math.min(maxHeight, (height + gap) / rows - gap)))
  return { columns, gap, itemWidth, caption, rowHeight, size: columns * rows }
}

export function masonryHeight(item: Pick<Illustration, 'width' | 'height'>, layout: ReturnType<typeof galleryLayout>) {
  const ratio = item.width && item.height && item.width > 0 && item.height > 0 ? item.height / item.width : 0.75
  return Math.round((layout.itemWidth - 2) * ratio + layout.caption)
}
