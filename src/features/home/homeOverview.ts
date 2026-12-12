import { getDb } from '../../database'
import { getTotalIllustrationCount } from '../illustrations/illustrationService'
import { getTotalNoteCount, getTotalOshiCount, getTotalTagCount } from '../notes/noteService'

interface RecentEntry {
  id: string
  title: string
  updated_at: string
  oshi_name: string | null
}

interface RecentNote extends RecentEntry {
  excerpt: string
  oshi_color: string | null
}

interface RecentPage extends RecentEntry {
  background: string
  book_title: string | null
}

// One bounded read covers all visible rows, including a tall, maximized window.
export const RECENT_LIMIT = 12

export async function fetchHomeOverview() {
  const db = await getDb()
  // Keep rich text, embedded images and page contents out of the startup path.
  const [oshis, notes, illustrations, tags, recentNotes, recentPages] = await Promise.all([
    getTotalOshiCount(), getTotalNoteCount(), getTotalIllustrationCount(), getTotalTagCount(),
    db.select<RecentNote[]>(`
      SELECT n.id, n.title, n.updated_at, substr(n.plain_text, 1, 120) AS excerpt,
             o.name AS oshi_name, o.color AS oshi_color
      FROM notes n LEFT JOIN oshis o ON o.id = n.oshi_id
      ORDER BY n.updated_at DESC, n.created_at DESC, n.id DESC LIMIT ${RECENT_LIMIT}`),
    db.select<RecentPage[]>(`
      SELECT p.id, p.title, p.updated_at, p.background, o.name AS oshi_name, b.title AS book_title
      FROM journal_pages p LEFT JOIN oshis o ON o.id = p.oshi_id
      LEFT JOIN journal_books b ON b.id = p.book_id
      ORDER BY p.updated_at DESC, p.created_at DESC, p.id DESC LIMIT ${RECENT_LIMIT}`),
  ])
  return { oshis, notes, illustrations, tags, recentNotes, recentPages }
}

export type HomeOverview = Awaited<ReturnType<typeof fetchHomeOverview>>
