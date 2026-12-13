import { useEditorState, type Editor } from '@tiptap/react'
import { Bold, Italic, Underline as UnderlineIcon, Strikethrough, Palette, Highlighter, Ban, Scissors } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { EmojiPicker } from '../ui/EmojiPicker'
import { useState, useRef, useEffect } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { SelectMenu } from '../ui/SelectMenu'

interface EditorToolbarProps {
  editor: Editor | null
  onInsertEmoji: (text: string) => void
  onSplit?: () => void
}

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px']
const COLORS = ['#EC4899', '#8B5CF6', '#60A5FA', '#34D399', '#FBBF24', '#F87171', '#4A1942', '#3B82F6', '#000000', '#FFFFFF']
const HIGHLIGHTS = ['#FEF08A', '#FBCFE8', '#BFDBFE', '#BBF7D0', '#FED7AA', '#E9D5FF', 'transparent']

function keepEditorFocus(event: ReactMouseEvent) {
  event.preventDefault()
}

function ToolBtn({ active, onClick, children, title }: { active?: boolean; onClick: () => void; children: ReactNode; title: string }) {
  return (
    <button
      type="button"
      onMouseDown={keepEditorFocus}
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`grid h-8 w-8 place-items-center rounded-md text-sm transition-colors ${
        active ? 'bg-accent/15 text-text-primary' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
      }`}
    >
      {children}
    </button>
  )
}

export function EditorToolbar({ editor, onInsertEmoji, onSplit }: EditorToolbarProps) {
  const { t } = useI18n()
  const [palette, setPalette] = useState<'color' | 'highlight' | null>(null)
  const paletteRef = useRef<HTMLDivElement>(null)
  const formatting = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      canSplit: !!onSplit && !!ed && !ed.state.selection.empty && !!ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to).trim(),
      bold: ed?.isActive('bold'),
      italic: ed?.isActive('italic'),
      underline: ed?.isActive('underline'),
      strike: ed?.isActive('strike'),
      fontSize: ed?.getAttributes('textStyle').fontSize ?? '',
      fontFamily: ed?.getAttributes('textStyle').fontFamily ?? '',
      color: ed?.getAttributes('textStyle').color,
      highlight: ed?.getAttributes('highlight').color,
    }),
  })

  useEffect(() => {
    if (!palette) return
    function outside(event: PointerEvent) {
      if (!paletteRef.current?.contains(event.target as Node)) setPalette(null)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setPalette(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [palette])

  if (!editor || !formatting) return null

  return (
    <div className="editor-tools relative flex flex-wrap items-center gap-1 border-b border-border-color bg-bg-secondary/30 px-3 py-2">
      <ToolBtn active={formatting.bold} onClick={() => editor.chain().focus().toggleBold().run()} title={t('noteEditor.bold')}>
        <Bold size={16} />
      </ToolBtn>
      <ToolBtn active={formatting.italic} onClick={() => editor.chain().focus().toggleItalic().run()} title={t('noteEditor.italic')}>
        <Italic size={16} />
      </ToolBtn>
      <ToolBtn active={formatting.underline} onClick={() => editor.chain().focus().toggleUnderline().run()} title={t('noteEditor.underline')}>
        <UnderlineIcon size={16} />
      </ToolBtn>
      <ToolBtn active={formatting.strike} onClick={() => editor.chain().focus().toggleStrike().run()} title={t('noteEditor.strike')}>
        <Strikethrough size={16} />
      </ToolBtn>

      <div className="w-px h-5 bg-border-color mx-1" />

      <SelectMenu
        value={formatting.fontSize}
        onChange={(value) => {
          if (value) editor.chain().focus().setFontSize(value).run()
        }}
        options={FONT_SIZES.map((size) => ({ value: size, label: size }))}
        placeholder={t('journalCreate.detail.fontSize')}
        ariaLabel={t('journalCreate.detail.fontSize')}
        size="sm"
        buttonClassName="w-full !min-w-0 !gap-1 !border-transparent !bg-transparent !px-2 hover:!bg-bg-tertiary"
        className="w-[6.2rem]"
        preserveFocusOnMouseDown
      />

      <SelectMenu
        value={formatting.fontFamily}
        onChange={(value) => {
          if (value) editor.chain().focus().setFontFamily(value).run()
        }}
        options={[
          { value: 'Quicksand', label: 'Quicksand' },
          { value: 'Nunito', label: 'Nunito' },
          { value: 'serif', label: 'Serif' },
          { value: 'monospace', label: 'Mono' },
          { value: 'cursive', label: 'Cursive' },
        ]}
        placeholder={t('journalCreate.detail.fontFamily')}
        ariaLabel={t('journalCreate.detail.fontFamily')}
        size="sm"
        buttonClassName="w-full !min-w-0 !gap-1 !border-transparent !bg-transparent !px-2 hover:!bg-bg-tertiary"
        className="w-[7.5rem]"
        preserveFocusOnMouseDown
      />

      <div className="w-px h-5 bg-border-color mx-1" />

      <div ref={paletteRef} className="editor-palette flex items-center gap-1">
        {(['color', 'highlight'] as const).map(mode => {
          const Icon = mode === 'color' ? Palette : Highlighter
          const label = mode === 'color' ? t('journalCreate.detail.textColor') : t('noteEditor.highlight')
          return (
            <button key={mode} type="button" onMouseDown={keepEditorFocus}
              title={label} aria-label={label} aria-expanded={palette === mode}
              onClick={() => setPalette(palette === mode ? null : mode)}
              className="grid h-8 w-8 place-content-center gap-0.5 rounded-md text-text-secondary transition-colors hover:bg-bg-tertiary aria-expanded:bg-accent/15">
              <Icon size={16} />
              <span className="h-0.5 rounded bg-current" style={{ backgroundColor: formatting[mode] }} />
            </button>
          )
        })}
        {palette && (
          <div className="absolute right-3 top-full z-50 mt-1 grid grid-cols-[repeat(6,max-content)] gap-2 rounded-xl border border-border-color bg-bg-primary p-3 shadow-e2">
            {(palette === 'color' ? [...COLORS, 'transparent'] : HIGHLIGHTS).map(color => (
              <button
                type="button"
                key={color}
                aria-label={color === 'transparent' ? t('common.clear') : color}
                onMouseDown={keepEditorFocus}
                onClick={() => {
                  const chain = editor.chain().focus()
                  if (palette === 'color') {
                    if (color === 'transparent') chain.unsetColor().run()
                    else chain.setColor(color).run()
                  } else if (color === 'transparent') chain.unsetHighlight().run()
                  else chain.setHighlight({ color }).run()
                  setPalette(null)
                }}
                className="grid h-6 w-6 place-items-center rounded-full border border-border-hover hover:ring-2 hover:ring-accent"
                style={{ backgroundColor: color }}
              >
                {color === 'transparent' && <Ban size={15} />}
              </button>
            ))}
          </div>
        )}
      </div>

      <EmojiPicker onSelect={onInsertEmoji} />
      {onSplit && <button type="button" onMouseDown={keepEditorFocus} disabled={!formatting.canSplit}
        onClick={onSplit} aria-label={t('reflections.split')} title={t(formatting.canSplit ? 'reflections.split' : 'reflections.splitHint')}
        className="reflection-split inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent enabled:bg-accent/10 enabled:hover:bg-accent/20 disabled:text-text-muted">
        <Scissors size={15}/><span>{t('reflections.split')}</span>
      </button>}
    </div>
  )
}
