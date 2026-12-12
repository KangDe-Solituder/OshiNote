import { useI18n } from '../../../i18n/useI18n'
import type { Note } from '../../../types'

export function NotePreview({ note }: { note: Pick<Note, 'title' | 'plain_text'> }) {
  const { t } = useI18n()
  const title = note.title.trim() || t('common.untitled')
  return (
    <div className="note-preview min-w-0 flex-1 overflow-hidden">
      <h3 title={title} className="line-clamp-2 shrink-0 break-words font-semibold leading-tight">{title}</h3>
      <div className="note-excerpt mt-1 min-h-0 flex-1">
        <p className="line-clamp-1 break-words text-xs text-text-secondary">{note.plain_text || t('common.noContent')}</p>
      </div>
    </div>
  )
}

export function NoteTags({ tags, limit = 3 }: { tags: string[]; limit?: number }) {
  // Leave room for short labels and the date beside long tags.
  const visible = tags.slice(0, limit)
  if (visible.length === 3 && visible.join('').length > 14) visible.pop()
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-text-secondary">
      {visible.map(tag => (
        <span key={tag} title={tag} className="min-w-0 max-w-[9em] truncate rounded-full bg-bg-tertiary px-2 py-0.5">{tag}</span>
      ))}
      {tags.length > visible.length && <span className="shrink-0" title={tags.slice(visible.length).join(' · ')}>+{tags.length - visible.length}</span>}
    </span>
  )
}
