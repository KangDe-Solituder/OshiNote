import { Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useI18n } from '../../../i18n/useI18n'
import type { NotePart } from '../../../features/notes/noteParts'

interface Props {
  parts: NotePart[]
  active: number
  select: (index: number) => void
  add: () => void
}

export function NotePartsBar({ parts, active, select, add }: Props) {
  const { t } = useI18n()
  const selected = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const tab = selected.current
    const row = tab?.parentElement
    if (!row || !tab) return
    if (tab.offsetLeft < row.scrollLeft) row.scrollLeft = tab.offsetLeft
    else if (tab.offsetLeft + tab.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = tab.offsetLeft + tab.offsetWidth - row.clientWidth
  }, [active, parts.length])

  return <div className="flex shrink-0 items-center gap-1 border-b border-border-color bg-bg-secondary/20 px-3 py-1.5 text-xs font-semibold text-text-secondary">
    <div className="relative flex min-w-0 items-center gap-1 overflow-x-auto">
      {parts.map((part, i) => <button type="button" key={part.id} ref={i === active ? selected : undefined}
        onClick={() => select(i)} aria-pressed={active === i} title={part.text.trim().slice(0, 140)}
        className="shrink-0 rounded-lg px-3 py-2 transition-colors hover:bg-bg-secondary aria-pressed:bg-accent/15 aria-pressed:text-accent">
        {i ? t('reflections.side', { index: i }) : t('reflections.main')}
      </button>)}
    </div>
    <button type="button" onClick={add}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-accent hover:bg-accent/10">
      <Plus size={15} />{t('reflections.add')}
    </button>
  </div>
}
