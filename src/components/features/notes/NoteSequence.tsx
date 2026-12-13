import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { moveSide, newPart, promotePart, type NotePart } from '../../../features/notes/noteParts'
import { splitReflection } from '../../../features/notes/splitReflection'
import { useI18n } from '../../../i18n/useI18n'
import { useThemeStore } from '../../../stores/themeStore'
import { useEditorStore } from '../../../stores/editorStore'
import { EditorToolbar } from '../../editor/EditorToolbar'
import { TipTapEditor } from '../../editor/TipTapEditor'
import { MOTION_EASING, useMotionTiming } from '../themes/uiMotion'
import { NotePartsBar } from './NotePartsBar'
import { ReflectionHeader } from './ReflectionHeader'
import './noteSequence.css'

interface Props {
  parts: NotePart[]
  setParts: Dispatch<SetStateAction<NotePart[]>>
  saved: NotePart[]
  summary: ReactNode
  cover: ReactNode
  children: ReactNode
}

export function NoteSequence({ parts, setParts, saved, summary, cover, children }: Props) {
  const { t } = useI18n()
  const layout = useThemeStore(s => s.reflectionLayout)
  const editor = useEditorStore(s => s.editor)
  const markDirty = useEditorStore(s => s.markDirty)
  const timing = useMotionTiming()
  const [activeId, setActiveId] = useState(parts[0].id)
  const [editing, setEditing] = useState(!saved.length)
  const active = Math.max(0, parts.findIndex(part => part.id === activeId))
  const multiple = parts.length > 1
  const pane = useRef<HTMLDivElement>(null)
  const frame = useRef(0)

  function stopScroll() {
    cancelAnimationFrame(frame.current)
  }

  useEffect(() => stopScroll, [])
  useLayoutEffect(() => {
    if (!saved.length) return
    setEditing(false)
    const current = useEditorStore.getState().editor
    if (current?.isFocused) current.view.dom.blur()
  }, [saved])

  function activate(id: string) {
    setActiveId(id)
    setEditing(true)
  }

  // The preceding card can still be shrinking. Follow the target's actual
  // layout while the animation runs instead of using its old position.
  function jump(part: NotePart) {
    stopScroll()
    activate(part.id)
    frame.current = requestAnimationFrame(start => {
      const viewport = pane.current
      const target = viewport?.querySelectorAll<HTMLElement>('[data-part]')
      const card = target && Array.from(target).find(el => el.dataset.part === part.id)
      if (!viewport || !card) return
      const current = useEditorStore.getState().editor
      if (current && !current.isDestroyed && card.contains(current.view.dom)) current.view.focus()
      const from = viewport.scrollTop
      const duration = timing.panel * 1000
      function scroll(now: number) {
        if (!viewport || !card?.isConnected) return
        const p = duration ? Math.min(1, (now - start) / duration) : 1
        const top = card.offsetTop - 12
        viewport.scrollTop = from + (top - from) * (1 - (1 - p) ** 3)
        if (p < 1) frame.current = requestAnimationFrame(scroll)
      }
      scroll(start)
    })
  }

  function change(next: NotePart[], selected: NotePart) {
    setParts(next)
    markDirty()
    jump(selected)
  }

  function add() {
    const part = newPart()
    change([...parts, part], part)
  }

  function split() {
    if (!editor || editor.isDestroyed) return
    const result = splitReflection(editor.state)
    if (!result) return
    // Dispatch before inserting: TipTap's onUpdate queues the shortened source.
    editor.view.dispatch(result.transaction)
    setParts(current => [...current.slice(0, active + 1), result.part, ...current.slice(active + 1)])
    jump(result.part)
  }

  function remove(index: number) {
    if (index && window.confirm(t('reflections.deleteConfirm', { index }))) {
      change(parts.filter((_, i) => i !== index), parts[index - 1])
    }
  }

  return <div className="note-sequence flex min-h-0 flex-1 flex-col" data-layout={multiple ? layout : 'single'}>
    <div className="reflection-controls relative z-30 shrink-0 border border-border-color bg-bg-primary">
      <NotePartsBar parts={parts} active={active} select={index => jump(parts[index])} add={add} />
      <EditorToolbar editor={editor} onSplit={split} onInsertEmoji={text => editor?.chain().focus().insertContent(text).run()} />
      <div className="reflection-summary px-4 py-2">{summary}</div>
    </div>
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={pane} className="reflection-scroll relative min-h-0 flex-1 overflow-y-auto"
        onPointerDown={stopScroll} onWheel={stopScroll} onKeyDown={stopScroll}>
        {cover}
        <div className="reflection-list">
          {parts.map((part, index) => {
            const label = index ? t('reflections.side', { index }) : t('reflections.main')
            const selected = index === active
            return <motion.section key={part.id} data-part={part.id} data-editing={selected && editing}
              className="reflection-sheet" aria-label={label}
              layout="position" layoutDependency={index} transition={{ duration: timing.panel, ease: MOTION_EASING.page }}>
              {multiple && <ReflectionHeader label={label} index={index} last={index === parts.length - 1}
                changed={saved[index] !== part} text={part.text} select={() => jump(part)}
                promote={() => change(promotePart(parts, index), part)}
                move={offset => change(moveSide(parts, index, offset), part)} remove={() => remove(index)} />}
              <TipTapEditor embedded active={selected} label={label} content={part.json}
                onActivate={() => activate(part.id)}
                onUpdate={(json, text) => {
                  activate(part.id)
                  setParts(previous => previous.map(row => row.id === part.id ? { ...row, json, text } : row))
                }} />
            </motion.section>
          })}
        </div>
        {multiple && <button type="button" onClick={add}
          className="mx-auto my-3 flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/10">
          <Plus size={16}/>{t('reflections.add')}
        </button>}
      </div>
      {children}
    </div>
  </div>
}
