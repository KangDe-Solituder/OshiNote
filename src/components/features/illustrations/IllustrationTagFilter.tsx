import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { OVERLAY_Z_INDEX } from '../../ui/overlay'
import { Check, ChevronDown, Tags } from 'lucide-react'
import clsx from 'clsx'
import { useI18n } from '../../../i18n/useI18n'
import { Button } from '../../ui/Button'

interface TagFilterProps {
  tags: { tag: string; count: number }[]
  value: string[]
  onChange: (tags: string[]) => void
}

export function IllustrationTagFilter({ tags, value, onChange }: TagFilterProps) {
  const { t } = useI18n()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<string[] | null>(null)
  const open = draft !== null

  useLayoutEffect(() => {
    if (!open) return
    const button = trigger.current!
    const bubble = panel.current!
    const place = () => {
      const rect = button.getBoundingClientRect()
      const above = rect.top - 20
      const below = window.innerHeight - rect.bottom - 20
      const up = below < 300 && above > below
      const left = rect.left + (rect.width - bubble.offsetWidth) / 2
      bubble.style.left = Math.max(12, Math.min(left, window.innerWidth - bubble.offsetWidth - 12)) + 'px'
      bubble.style.top = up ? 'auto' : rect.bottom + 8 + 'px'
      bubble.style.bottom = up ? window.innerHeight - rect.top + 8 + 'px' : 'auto'
      bubble.style.maxHeight = Math.max(0, up ? above : below) + 'px'
    }
    const dismiss = (event: Event) => {
      const node = event.target as Node
      if (!button.contains(node) && !bubble.contains(node)) setDraft(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setDraft(null)
      button.focus()
    }
    place()
    bubble.focus({ preventScroll: true })
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    const observer = new ResizeObserver(place)
    observer.observe(button)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      observer.disconnect()
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={trigger} type="button" aria-haspopup="dialog" aria-controls={id} aria-expanded={open}
        onClick={() => setDraft(open ? null : value)}
        className={clsx('flex h-10 w-[clamp(150px,18cqw,180px)] shrink-0 items-center gap-2 rounded-2xl border px-4 text-sm font-medium transition-colors',
          open || value.length ? 'border-accent bg-accent-soft/40 text-accent' : 'border-border-color bg-bg-card text-text-secondary hover:border-border-hover')}
        title={value.join(' · ') || t('notes.allTags')}
      >
        <Tags size={16} className="shrink-0 text-accent" />
        <span className="truncate">{value.length === 1 ? '#' + value[0] : value.length ? t('illustrations.tags') : t('notes.allTags')}</span>
        {value.length > 1 && <span className="rounded-full bg-accent-soft px-2 text-xs font-semibold">{value.length}</span>}
        <ChevronDown size={14} className={clsx('ml-auto shrink-0', open && 'rotate-180')} />
      </button>
      {draft && createPortal(
        <div
          ref={panel} id={id} role="dialog" tabIndex={-1} aria-label={t('illustrations.tags')}
          style={{ zIndex: OVERLAY_Z_INDEX.popover }}
          className="fixed flex w-[min(38rem,calc(100vw-24px))] flex-col overflow-auto rounded-2xl border border-border-color bg-bg-primary text-text-primary shadow-2xl outline-none"
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-border-color px-5 py-4">
            <span className="rounded-full bg-accent-soft p-2.5 text-accent"><Tags size={19} /></span>
            <div>
              <h2 className="font-semibold">{t('illustrations.tags')}</h2>
              <p className="text-xs text-text-muted">{t('illustrations.tagMatchAll')}</p>
            </div>
          </div>
          <div className="flex max-h-[44vh] min-h-12 flex-wrap items-center gap-2 overflow-y-auto overscroll-contain p-4">
            {tags.length === 0 && <span className="mx-auto text-sm text-text-muted">{t('notes.noTags')}</span>}
            {tags.map(({ tag, count }) => {
              const checked = draft.includes(tag)
              const weight = Math.log(count) / Math.log(Math.max(2, tags[0].count))
              return (
                <button
                  type="button" key={tag} aria-pressed={checked}
                  onClick={() => setDraft(checked ? draft.filter(name => name !== tag) : [...draft, tag])}
                  className={clsx('inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 transition-colors',
                    checked ? 'border-accent bg-accent-soft text-accent' : 'border-border-color bg-bg-card text-text-secondary hover:border-accent hover:text-accent')}
                >
                  <span className="break-all text-left font-semibold" style={{ fontSize: 0.8 + weight * 0.4 + 'rem' }}>
                    <span className="inline-block w-[1em] text-center">{checked ? '✓' : '#'}</span>{tag}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums opacity-75">({count})</span>
                </button>
              )
            })}
          </div>
          <div className="flex shrink-0 items-center justify-between border-t border-border-color px-4 py-3">
            <Button size="sm" variant="ghost" disabled={!draft.length} onClick={() => setDraft([])}>
              {t('illustrations.clearTags')}
            </Button>
            <Button size="sm" onClick={() => {
              onChange(draft)
              setDraft(null)
              trigger.current?.focus()
            }}>
              <Check size={15} />{t('illustrations.applyTags')}{draft.length > 0 && ` (${draft.length})`}
            </Button>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
