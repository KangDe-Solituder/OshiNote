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

// The viewport excludes the toolbar and pager. Keep metadata and list thumbnails
// at readable sizes, letting grid crops absorb the remaining vertical space.
export function galleryLayout(width: number, height: number, rem: number, mode: GalleryMode) {
  const list = mode === 'list'
  const gap = list ? rem / 4 : Math.min(1.25 * rem, Math.max(0.75 * rem, width / 100))
  const minWidth = mode === 'masonry' ? 16 * rem : Math.min(14.5 * rem, Math.max(13.5 * rem, height * 0.36))
  const columns = list ? 1 : Math.max(1, Math.floor((width + gap) / (minWidth + gap)))
  const itemWidth = (width - (columns - 1) * gap) / columns
  const caption = 5.5 * rem + 2
  const target = list ? 4.25 * rem : caption + (itemWidth - 2) * 0.75
  const minHeight = list ? target : caption + Math.max(6 * rem, (itemWidth - 2) * 0.52)
  const rows = Math.max(1, Math.min(
    Math.round((height + gap) / (target + gap)),
    Math.floor((height + gap) / (minHeight + gap))
  ))
  // A short window can fit one row even when there isn't room for the usual crop.
  const floor = list ? target : caption + 5 * rem
  const rowHeight = Math.floor(Math.max(floor, Math.min(target * 1.2, (height + gap) / rows - gap)))
  return { columns, gap, itemWidth, caption, rowHeight, size: columns * rows }
}

export function masonryHeight(item: Pick<Illustration, 'width' | 'height'>, layout: ReturnType<typeof galleryLayout>) {
  const ratio = item.width && item.height && item.width > 0 && item.height > 0 ? item.height / item.width : 0.75
  return Math.round((layout.itemWidth - 2) * ratio + layout.caption)
}
