import type { Song } from './songbook'

export type SheetMode = 'poster' | 'reading'
export type SongLine = { title: string; artist: string }
export type Measure = (text: string, artist: boolean) => number

// Match the supplied Japanese reading order when available. Keep songs by the same
// performer in insertion order, and include new artists even without a reading.
export function orderedSongs(songs: Song[], order: string[]) {
  const rank = new Map(order.map((artist, i) => [artist, i]))
  const priority = (name: string) => name ? rank.get(name) ?? order.length : order.length + 1
  return [...songs].sort((a, b) =>
    priority(a.artist) - priority(b.artist) || a.artist.localeCompare(b.artist, 'ja'))
}

export function sheetLayout(count: number, mode: SheetMode, page: number) {
  const columns = mode === 'poster' ? 3 : 2
  const pages = Math.max(1, Math.ceil(count / (columns === 3 ? 162 : 82)))
  const slots = pages * columns
  const offset = (slot: number) => Math.floor(count / slots) * slot + Math.min(count % slots, slot)
  return {
    pages,
    ranges: Array.from({ length: columns }, (_, i) => {
      const slot = page * columns + i
      return { start: offset(slot), end: offset(slot + 1) }
    }),
  }
}

function wrap(text: string, width: number, measure: (s: string) => number) {
  const lines: string[] = []
  let current = ''
  for (const char of text) {
    if (current && measure(current + char) > width) {
      lines.push(current)
      current = ''
    }
    current += char
  }
  if (current) lines.push(current)
  return lines
}

export function songLines(song: Song, width: number, measure: Measure): SongLine[] {
  const credit = [song.artist, song.review && '要確認'].filter(Boolean).join(' · ')
  const title = wrap(song.title, width, s => measure(s, false))
  const lines = title.map(text => ({ title: text, artist: '' }))
  if (!credit) return lines
  const last = lines.at(-1)!
  if (measure(last.title, false) + measure(' · ' + credit, true) <= width) {
    last.artist = ' · ' + credit
  } else {
    for (const artist of wrap(credit, width, s => measure(s, true))) lines.push({ title: '', artist })
  }
  return lines
}
