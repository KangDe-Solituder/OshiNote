import { isRecord } from '../../utils/safeJson'

export interface Song { id: string; title: string; artist: string; review: boolean }
export interface Performance { songId: string; seconds: number | null }
export interface Show {
  id: string
  title: string
  url: string
  date: string
  source: string
  comment: string
  memo: string
  tracks: Performance[]
}
export interface Songbook { version: 1; songs: Song[]; shows: Show[] }

export const emptyBook: Songbook = { version: 1, songs: [], shows: [] }
export const normalize = (s: string) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
export const songKey = (s: Pick<Song, 'title' | 'artist'>) => JSON.stringify([normalize(s.title), normalize(s.artist)])

export function parseTime(value: string): number | null {
  if (!value.trim()) return null
  if (!/^(?:\d{1,2}:)?\d{1,2}:[0-5]\d$/.test(value.trim())) return NaN
  const parts = value.trim().split(':').map(Number)
  if (parts.length === 3 && parts[1] > 59) return NaN
  return parts.reduce((sum, n) => sum * 60 + n, 0)
}

export function formatTime(seconds: number | null) {
  if (seconds == null) return ''
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return parts.map(n => String(n).padStart(2, '0')).join(':')
}

export function validUrl(value: string) {
  try {
    const u = new URL(value)
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
  } catch { return false }
}

export function playbackUrl(show: Show, seconds?: number | null, comment = false) {
  if (!validUrl(show.url)) return ''
  const u = new URL(show.url)
  if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) {
    if (seconds != null || comment) {
      for (const field of ['start', 't', 'lc']) u.searchParams.delete(field)
      u.hash = ''
    }
    if (comment && show.comment) u.searchParams.set('lc', show.comment)
    else if (seconds != null) u.searchParams.set('t', seconds + 's')
  }
  return u.href
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid songbook')
}

export function parseBook(payload: string): Songbook {
  const data: unknown = JSON.parse(payload)
  check(isRecord(data) && data.version === 1 && Array.isArray(data.songs) && Array.isArray(data.shows))
  const ids = new Set<string>(), shows = new Set<string>(), names = new Set<string>()
  for (const s of data.songs) {
    check(isRecord(s) && typeof s.id === 'string' && s.id && !ids.has(s.id) && typeof s.title === 'string' && s.title.trim() && typeof s.artist === 'string' && typeof s.review === 'boolean')
    const key = songKey({ title: s.title, artist: s.artist })
    check(!names.has(key))
    names.add(key)
    ids.add(s.id)
  }
  for (const s of data.shows) {
    check(isRecord(s) && typeof s.id === 'string' && s.id && !shows.has(s.id) && typeof s.title === 'string' && s.title.trim())
    shows.add(s.id)
    check(typeof s.url === 'string' && (!s.url || validUrl(s.url)) && typeof s.date === 'string' && (!s.date || /^\d{4}-\d\d-\d\d$/.test(s.date)))
    check(typeof s.source === 'string' && typeof s.comment === 'string' && typeof s.memo === 'string' && Array.isArray(s.tracks))
    for (const row of s.tracks) {
      check(isRecord(row) && typeof row.songId === 'string' && ids.has(row.songId))
      check(row.seconds === null || (typeof row.seconds === 'number' && Number.isInteger(row.seconds) && row.seconds >= 0 && row.seconds < 360000))
    }
  }
  return data as unknown as Songbook
}

// Preserve local edits, including renamed titles and corrections to imported times.
export function mergeBooks(current: Songbook, incoming: Songbook): Songbook {
  const songs = [...current.songs]
  const mapping = new Map<string, string>()
  for (const song of incoming.songs) {
    const existing = songs.find(row => row.id === song.id) || songs.find(row => songKey(row) === songKey(song))
    mapping.set(song.id, existing?.id || song.id)
    if (!existing) songs.push(song)
  }
  const shows = incoming.shows.filter(show => !current.shows.some(s => s.id === show.id))
    .map(show => ({ ...show, tracks: show.tracks.map(row => ({ ...row, songId: mapping.get(row.songId)! })) }))
  return { version: 1, songs, shows: [...current.shows, ...shows] }
}

export function bookCsv(book: Songbook) {
  const songs = new Map(book.songs.map(s => [s.id, s]))
  const used = new Set<string>()
  const rows = [['曲名', 'アーティスト', '配信', '日付', 'No.', '時間', 'URL', '出典', 'コメント', '要確認', 'メモ']]
  for (const show of book.shows) {
    const tracks = show.tracks.length ? show.tracks : [{ songId: '', seconds: null }]
    tracks.forEach(({ songId, seconds }, i) => {
      const song = songs.get(songId)
      used.add(songId)
      rows.push([song?.title || '', song?.artist || '', show.title, show.date, song ? String(i + 1) : '', formatTime(seconds), playbackUrl(show, seconds), show.source, show.comment ? playbackUrl(show, null, true) : '', song?.review ? '✓' : '', show.memo])
    })
  }
  for (const song of book.songs) if (!used.has(song.id)) rows.push([song.title, song.artist, '', '', '', '', '', '', '', song.review ? '✓' : '', ''])
  return '\uFEFF' + rows.map(row => row.map(cell => '"' + cell.replace(/^[\s]*[=+@-]/, "'$&").replaceAll('"', '""') + '"').join(',')).join('\r\n')
}

export function byArtist(songs: Song[]) {
  const groups = new Map<string, Song[]>()
  for (const s of songs) {
    if (!groups.has(s.artist)) groups.set(s.artist, [])
    groups.get(s.artist)!.push(s)
  }
  return [...groups].sort(([a], [b]) => (a || '～').localeCompare(b || '～', 'ja'))
}
