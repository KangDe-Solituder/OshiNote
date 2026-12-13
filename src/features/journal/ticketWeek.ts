import { getDb } from '../../database'
import type { CalendarNote, OshiSchedule, OshiScheduleOverride } from '../../types'
import { fetchOverrides, fetchSchedules } from '../schedule/scheduleService'
import { expandOccurrences, resolveOccurrence, toLocalDateKey } from '../schedule/scheduleModel'
import { fetchArchivesByOshi } from '../oshis/archiveService'
import { arrangeTickets, type TicketContent } from './tickets'
import type { WeeklyRecapHandoff } from './weeklyRecap'

type TicketNote = CalendarNote & { plain_text: string }

export function weekEntries(notes: TicketNote[], schedules: OshiSchedule[], overrides: OshiScheduleOverride[],
  archives: Map<string, string>, start: string, end: string): TicketContent[] {
  const rows: TicketContent[] = notes.map(note => ({
    title: note.title, body: note.plain_text, date: note.created_at.slice(0, 16).replace('T', ' '),
    platform: archives.get(note.archive_id || '') || '',
  }))
  for (const schedule of schedules) {
    for (const date of expandOccurrences(schedule, start, end)) {
      const sameDay = notes.filter(note => note.created_at.slice(0, 10) === date)
      const override = overrides.find(o => o.schedule_id === schedule.id && o.date === date)
      const entry = resolveOccurrence(schedule, date, sameDay, override || null, toLocalDateKey(new Date()))
      if (entry.state !== 'done' || entry.matchedNote) continue
      if (sameDay.some(n => n.title && n.title === schedule.title)) continue
      rows.push({ title: schedule.title, body: '', date: [date, schedule.time].filter(Boolean).join(' '), platform: archives.get(schedule.archive_id) || '' })
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}

export async function loadWeek(oshiId: string, start: string, end: string) {
  const db = await getDb()
  const [notes, schedules, overrides, archives] = await Promise.all([
    db.select<TicketNote[]>('SELECT id, title, created_at, archive_id, plain_text, source_url FROM notes WHERE oshi_id = ? AND date(created_at) BETWEEN ? AND ? ORDER BY created_at, id', [oshiId, start, end]),
    fetchSchedules(oshiId), fetchOverrides(oshiId, start, end), fetchArchivesByOshi(oshiId),
  ])
  return weekEntries(notes, schedules, overrides, new Map(archives.map(a => [a.id, a.name])), start, end)
}

export function prepareBoard(oshiId: string, title: string, dateLabel: string, entries: TicketContent[]): WeeklyRecapHandoff {
  return { tickets: true, oshiId, title, dateLabel, background: 'grid', orientation: 'landscape', items: arrangeTickets(entries) }
}
