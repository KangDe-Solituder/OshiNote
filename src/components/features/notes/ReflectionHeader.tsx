import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, Copy, Ellipsis, Trash2 } from 'lucide-react'
import { useI18n } from '../../../i18n/useI18n'

interface Props {
  index: number
  last: boolean
  label: string
  text: string
  changed: boolean
  select: () => void
  promote: () => void
  move: (offset: -1 | 1) => void
  remove: () => void
}

export function ReflectionHeader({ index, last, label, text, changed, select, promote, move, remove }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 1800)
    return () => clearTimeout(timer)
  }, [message])

  useEffect(() => {
    if (!open) return
    function dismiss(e: PointerEvent) {
      if (!menu.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage(t('reflections.copied'))
    } catch { setMessage(t('reflections.copyFailed')) }
  }

  return <div className="reflection-heading flex items-center gap-2 px-4 pt-2 text-xs font-semibold text-text-muted">
    <button type="button" className="inline-flex items-center gap-2 py-2" onClick={select}>
      {label}
      {changed && <span title={t('noteEditor.unsavedTitle')} className="h-1.5 w-1.5 rounded-full bg-accent" />}
    </button>
    <span role="status" className="ml-auto text-xs font-normal">{message}</span>
    {index > 0 && <button type="button" onClick={promote} className="reflection-promote inline-flex items-center gap-1 rounded-lg p-1.5 hover:bg-accent/10 hover:text-accent">
      <ArrowUpToLine size={14}/>{t('reflections.promote')}
    </button>}
    <div ref={menu} className="relative" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false)
    }}>
      <button ref={trigger} type="button" aria-label={t('reflections.more')} aria-expanded={open} onClick={() => setOpen(!open)}
        className="rounded-lg p-1.5 hover:bg-bg-secondary hover:text-text-primary"><Ellipsis size={17}/></button>
      {open && <div className="reflection-menu absolute right-0 top-full z-30 grid w-max min-w-32 rounded-xl border border-border-color bg-bg-primary p-1 shadow-e2" onClick={() => setOpen(false)}>
        {index > 0 && <>
          <button type="button" disabled={index === 1} onClick={() => move(-1)}><ArrowUp size={14}/>{t('reflections.up')}</button>
          <button type="button" disabled={last} onClick={() => move(1)}><ArrowDown size={14}/>{t('reflections.down')}</button>
        </>}
        <button type="button" disabled={!text} onClick={copy}><Copy size={14}/>{t('reflections.copy')}</button>
        {index > 0 && <button type="button" className="text-red-500" onClick={remove}><Trash2 size={14}/>{t('reflections.delete')}</button>}
      </div>}
    </div>
  </div>
}
