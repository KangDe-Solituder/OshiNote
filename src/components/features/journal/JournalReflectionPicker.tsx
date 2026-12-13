import { useState } from 'react'
import { Inbox, RotateCcw } from 'lucide-react'
import { readNoteParts } from '../../../features/notes/noteParts'
import type { ReflectionClip } from '../../../features/journal/journalReflections'
import type { Note } from '../../../types'
import { useI18n } from '../../../i18n/useI18n'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'

interface Props {
  note: Note
  mainPlaced: boolean
  onClose: () => void
  onStage: (clips: ReflectionClip[]) => void
}

export function JournalReflectionPicker({ note, mainPlaced, onClose, onStage }: Props) {
  const { t } = useI18n()
  const [parts] = useState(() => readNoteParts(note))
  const [rows, setRows] = useState(() => parts.map(({ text }, i) => ({
    selected: i === 0 && !mainPlaced && !!text.trim(), text,
  })))
  function update(index: number, patch: Partial<typeof rows[number]>) {
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row))
  }
  const clips = rows.flatMap(({ text, selected }, index) => selected && text.trim() ? [{ text, index }] : [])

  return <Modal open onClose={onClose} title={t('reflections.pick')} contentClassName="max-w-2xl">
    <p className="truncate text-sm font-semibold text-text-primary">{note.title}</p>
    <p className="mt-1 text-xs leading-relaxed text-text-muted">{t('reflections.hint')}</p>
    <div className="my-4 grid max-h-[50vh] gap-3 overflow-y-auto pr-1">
      {rows.map(({ selected, text }, i) => {
        const label = i ? t('reflections.side', { index: i }) : t('reflections.main')
        const placed = !i && mainPlaced
        return <section key={parts[i].id} className={`rounded-xl border p-3 ${selected ? 'border-accent/60 bg-accent/5' : 'border-border-color'}`}>
          <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" disabled={placed || !text.trim()} className="h-4 w-4 accent-accent" checked={selected}
                onChange={e => update(i, { selected: e.target.checked })} />
              {label}
            </label>
            {placed ? <span className="text-xs text-text-muted">{t('journalCreate.placed')}</span>
              : text !== parts[i].text && <button type="button" className="flex items-center gap-1 text-xs text-accent"
                onClick={() => update(i, { text: parts[i].text, selected: !!parts[i].text.trim() })}>
                <RotateCcw size={13}/>{t('reflections.restore')}
              </button>}
          </div>
          <textarea aria-label={label} rows={i ? 3 : 5} readOnly={placed} value={text} placeholder={t('common.noContent')}
            className="block max-h-72 min-h-14 w-full resize-y rounded-lg bg-bg-primary/60 p-2 text-sm leading-relaxed text-text-secondary focus:outline-accent"
            onChange={e => update(i, { text: e.target.value, selected: !!e.target.value.trim() })}/>
        </section>
      })}
    </div>
    <div className="flex justify-end gap-2">
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button disabled={!clips.length} onClick={() => onStage(clips)}><Inbox size={16}/>{t('reflections.stage', { count: clips.length })}</Button>
    </div>
  </Modal>
}
