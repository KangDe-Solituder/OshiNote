import { ReportItems } from './ReportItems'
import clsx from 'clsx'
import { useState } from 'react'
import { ImageIcon, LayoutTemplate, StickyNote } from 'lucide-react'
import type { JournalDraftItem, Oshi, JournalPage, JournalPageOrientation } from '../../../types'
import { useI18n } from '../../../i18n/useI18n'
import { JOURNAL_BACKGROUND_PRESETS } from '../../../features/journal/journalBackgrounds'
import { getJournalPageSize } from '../../../features/journal/journalLayout'
import {
  JOURNAL_PAGE_TEMPLATES,
  getJournalPageTemplateDefinition,
  type JournalPageTemplateDefinition,
} from '../../../features/journal/journalPageTemplates'
import { getJournalMaterialDefinition } from '../../../features/journal/journalMaterials'
import { Button } from '../../ui/Button'
import { SelectMenu } from '../../ui/SelectMenu'
import { getPageBackground } from './journalCanvasStyle'
import { createTemplateDecorationItems } from '../../../features/journal/journalPageTemplates'
import { JournalDraftItemRenderer } from './JournalDraftItemRenderer'

interface JournalSetupStepProps {
  previewItems: JournalDraftItem[]
  oshis: Oshi[]
  selectedOshiId: string
  title: string
  dateLabel: string
  description: string
  background: string
  orientation: JournalPageOrientation
  templateId: string | null
  editMode: boolean
  availableTemplateIds: string[]
  reusableLayouts: JournalPageTemplateDefinition[]
  recentPages: JournalPage[]
  loadingLayout: boolean
  onReusePage: (id: string) => void
  onSaveTemplate: () => void
  onOshiChange: (oshiId: string) => void
  onTitleChange: (value: string) => void
  onDateLabelChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onBackgroundChange: (value: string) => void
  onOrientationChange: (value: JournalPageOrientation) => void
  onTemplateChange: (templateId: string | null) => void
  onNext: () => void
}

export function JournalSetupStep({
  previewItems,
  oshis,
  selectedOshiId,
  title,
  dateLabel,
  description,
  background,
  orientation,
  templateId,
  editMode,
  availableTemplateIds, reusableLayouts, recentPages, loadingLayout, onReusePage, onSaveTemplate,
  onOshiChange,
  onTitleChange,
  onDateLabelChange,
  onDescriptionChange,
  onBackgroundChange,
  onOrientationChange,
  onTemplateChange,
  onNext,
}: JournalSetupStepProps) {
  const { t } = useI18n()
  const [moreTemplates, setMoreTemplates] = useState(false)
  const isReport = templateId?.startsWith('weekly-tickets-')
  const selectedTemplate = getJournalPageTemplateDefinition(templateId)
  const customized = Boolean(selectedTemplate && (
    selectedTemplate.background !== background
    || selectedTemplate.preferredOrientation !== orientation
  ))

  return (
    <main className="page-content">
      <section className="journal-setup mx-auto grid min-w-0 max-w-[102rem] grid-cols-1 gap-5">
        <div className="journal-setup-fields grid min-w-0 gap-5 rounded-2xl border border-border-color bg-bg-secondary/45 p-4">
          <div className="grid auto-rows-fr gap-x-4 gap-y-5 md:grid-cols-2">
            <label className="grid min-w-0 content-start gap-1.5 text-xs font-medium text-text-muted">
              {t('journalEditor.setup.oshi')}
              <SelectMenu
                value={selectedOshiId}
                onChange={onOshiChange}
                options={oshis.map((oshi) => ({ value: oshi.id, label: oshi.name }))}
                placeholder={t('journalEditor.setup.chooseOshi')}
                ariaLabel={t('journalEditor.setup.chooseOshi')}
                className="w-full"
                buttonClassName="h-14 w-full rounded-xl text-text-primary"
                menuClassName="w-full"
              />
            </label>
            <label className="grid min-w-0 content-start gap-1.5 text-xs font-medium text-text-muted">
              {t('journalEditor.setup.pageTitle')}
              <input value={title} onChange={(event) => onTitleChange(event.target.value)} className={`${fieldClassName} h-14 w-full`} placeholder={t('journalEditor.setup.pageTitlePlaceholder')} />
            </label>
            <label className="grid min-w-0 content-start gap-1.5 text-xs font-medium text-text-muted">
              {t('journalEditor.setup.dateLabel')}
              <input value={dateLabel} onChange={(event) => onDateLabelChange(event.target.value)} className={`${fieldClassName} h-14 w-full`} placeholder={t('journalEditor.setup.dateLabelPlaceholder')} />
            </label>
            <label className="grid min-w-0 content-start gap-1.5 text-xs font-medium text-text-muted">
              {t('journalEditor.setup.description')}
              <input value={description} onChange={(event) => onDescriptionChange(event.target.value)} className={`${fieldClassName} h-14 w-full`} placeholder={t('journalEditor.setup.descriptionPlaceholder')} />
            </label>
          </div>
          <div className="rounded-2xl border border-border-color bg-bg-primary/70 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{t('journalCreate.preview')}</p>
              {customized && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-text-primary">{t('journalTemplates.customized')}</span>}
            </div>
            <EmptyPagePreview items={isReport ? previewItems : undefined} background={background} orientation={orientation} template={selectedTemplate} />
          </div>
        </div>

        <section className="journal-template-options grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-border-color p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-text-primary">{t('journalTemplates.startingLayout')}</p>
            <Button size="sm" onClick={onSaveTemplate}>{t('journalEdit.saveTemplate')}</Button>
          </div>
          {!editMode && <>
            <label className="grid gap-2 text-xs text-text-secondary">{t('journalEdit.reuse')}
              <select value="" disabled={loadingLayout} onChange={event => onReusePage(event.target.value)} className={fieldClassName}>
                <option value="" disabled>{loadingLayout ? t('common.loading') : t('journalEdit.choosePage')}</option>
                {recentPages.map(page => <option key={page.id} value={page.id}>{page.title} · {page.date_label}</option>)}
              </select>
            </label>
            <p className="text-xs text-text-muted">{t('journalEdit.reuseHint')}</p>
            <div className="flex gap-3 overflow-x-auto pb-2">
              <TemplateChoiceCard selected={!templateId} onClick={() => onTemplateChange(null)} title={t('journalTemplates.blank.name')} description={t('journalTemplates.blank.description')} />
              {JOURNAL_PAGE_TEMPLATES.filter(template => availableTemplateIds.includes(template.id)).filter(template => template.id.startsWith('weekly-reflections')).map(template => <TemplateChoiceCard key={template.id} template={template} selected={!!templateId?.startsWith('weekly-reflections')} onClick={() => onTemplateChange(template.id)} title={t(template.nameKey)} description={t(template.descriptionKey)} />)}
              {JOURNAL_PAGE_TEMPLATES.filter(template => template.id.startsWith('weekly-tickets-') && availableTemplateIds.includes(template.id)).map(template =>
                <TemplateChoiceCard key={template.id} template={isReport && selectedTemplate || template} selected={!!isReport} onClick={() => onTemplateChange(isReport ? templateId : template.id)} title={t(template.nameKey)} description={t(template.descriptionKey)} />)}
              {reusableLayouts.map(template => <TemplateChoiceCard key={template.id} template={template} selected={templateId === template.id} onClick={() => onTemplateChange(template.id)} title={template.name || t(template.nameKey)} description={t('journalEdit.reuseHint')} />)}
            </div>
            {templateId?.startsWith('weekly-reflections-') && <label className="flex items-center gap-3 text-sm text-text-secondary">{t('journalEdit.weeklyCount')}<select value={templateId} onChange={event => onTemplateChange(event.target.value)} className={fieldClassName}>{[2, 3, 4, 5, 6].map(count => <option key={count} value={'weekly-reflections-' + count}>{count}</option>)}</select></label>}
            <button type="button" aria-expanded={moreTemplates} onClick={() => setMoreTemplates(value => !value)} className="text-left text-xs text-accent">{t('journalEdit.moreTemplates')}</button>
            {moreTemplates && <div className="flex gap-3 overflow-x-auto pb-2">{JOURNAL_PAGE_TEMPLATES.filter(template => availableTemplateIds.includes(template.id)).filter(template => !template.id.startsWith('weekly-')).map(template => <TemplateChoiceCard key={template.id} template={template} selected={templateId === template.id} onClick={() => onTemplateChange(template.id)} title={t(template.nameKey)} description={t(template.descriptionKey)} />)}</div>}
          </>}
          {isReport && templateId && <div className="flex flex-wrap items-center gap-5 text-sm text-text-secondary">
            <label className="flex items-center gap-3">{t('report.count')}
              <select value={templateId.split('-')[2]} onChange={event => onTemplateChange('weekly-tickets-' + event.target.value)} className={fieldClassName}>
                {[2, 3, 4, 5, 6, 7].map(count => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
            {templateId.startsWith('weekly-tickets-7') && <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="accent-accent" checked={templateId.endsWith('-finale')} onChange={event => onTemplateChange(event.target.checked ? 'weekly-tickets-7-finale' : 'weekly-tickets-7')} />
              {t('report.finale')}
            </label>}
          </div>}
        </section>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">{t('journalCreate.orientation')}</p>
          <div className="grid max-w-lg grid-cols-2 gap-2">
            {(['portrait', 'landscape'] as const).map((value) => (
              <button
                key={value}
                type="button"
                disabled={isReport && value === 'portrait'}
                aria-pressed={orientation === value}
                onClick={() => onOrientationChange(value)}
                className={clsx(
                  'h-12 rounded-xl border px-3 text-sm font-semibold transition-colors disabled:opacity-40',
                  orientation === value ? 'border-accent bg-accent/10 text-text-primary' : 'border-border-color bg-bg-secondary text-text-secondary hover:border-border-hover'
                )}
              >
                {t(`journalCreate.orientation.${value}` as never)}
              </button>
            ))}
          </div>
        </div>

        <div className="journal-backgrounds grid grid-cols-2 gap-3">
          {JOURNAL_BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onBackgroundChange(preset.id)}
              aria-pressed={background === preset.id}
              className={clsx(
                'overflow-hidden rounded-xl border bg-bg-secondary text-left transition-colors hover:border-border-hover',
                background === preset.id ? 'border-accent ring-2 ring-accent-soft' : 'border-border-color'
              )}
            >
              <span className="block h-24" style={preset.previewStyle} />
              <span className="block p-3">
                <span className="block text-sm font-semibold text-text-primary">{t(preset.labelKey)}</span>
                <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-text-muted">{t(preset.descriptionKey)}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={onNext} disabled={!selectedOshiId}>
            {t('journalCreate.next')}
          </Button>
        </div>
      </section>
    </main>
  )
}

function TemplateChoiceCard({ template, selected, title, description, onClick }: {
  template?: JournalPageTemplateDefinition
  selected: boolean
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={clsx(
        'w-52 shrink-0 snap-start overflow-hidden rounded-xl border bg-bg-secondary text-left transition-colors',
        selected ? 'border-accent ring-2 ring-accent-soft' : 'border-border-color hover:border-border-hover'
      )}
    >
      <TemplateMiniPreview template={template} />
      <span className="block h-24 overflow-hidden p-3">
        <span className="block truncate text-sm font-semibold text-text-primary">{title}</span>
        <span className="mt-1 block max-h-8 overflow-hidden text-xs leading-4 text-text-muted">{description}</span>
      </span>
    </button>
  )
}

export function TemplateMiniPreview({ template, className }: { template?: JournalPageTemplateDefinition; className?: string }) {
  const orientation = template?.preferredOrientation || 'portrait'
  return (
    <span className={clsx('flex h-28 items-center justify-center bg-bg-primary/55 p-2', className)}>
      <span
        className="relative block overflow-hidden rounded-lg border border-border-color shadow-sm"
        style={{
          width: orientation === 'landscape' ? 150 : 86,
          height: orientation === 'landscape' ? 107 : 104,
          ...getPageBackground(template?.background || 'paper'),
        }}
      >
        {!template && <LayoutTemplate size={22} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-text-muted/45" />}
        {template?.slots.map((templateSlot) => {
          const Icon = templateSlot.kind === 'note' ? StickyNote : ImageIcon
          return (
            <span
              key={templateSlot.id}
              className="absolute flex items-center justify-center rounded border border-dashed border-accent/65 bg-bg-primary/35 text-accent/75"
              style={{
                left: `${templateSlot.layout.x * 100}%`,
                top: `${templateSlot.layout.y * 100}%`,
                width: `${templateSlot.layout.width * 100}%`,
                height: `${templateSlot.layout.height * 100}%`,
                transform: `rotate(${templateSlot.layout.rotation}deg)`,
              }}
            >
              <Icon size={10} />
            </span>
          )
        })}
        {!template?.id.startsWith('weekly-tickets-') && template?.decorations.map((decoration, index) => {
          const material = getJournalMaterialDefinition(decoration.materialId)
          const color = typeof material?.defaultStyle.color === 'string' ? material.defaultStyle.color : '#d9c4ff'
          return (
            <span
              key={`${decoration.materialId}-${index}`}
              className="absolute block rounded-sm opacity-80"
              style={{
                left: `${decoration.layout.x * 100}%`,
                top: `${decoration.layout.y * 100}%`,
                width: `${decoration.layout.width * 100}%`,
                height: `${decoration.layout.height * 100}%`,
                transform: `rotate(${decoration.layout.rotation}deg)`,
                backgroundColor: color,
              }}
            />
          )
        })}
        {template && <TemplateDecorationPreview template={template} width={orientation === 'landscape' ? 150 : 86} />}
      </span>
    </span>
  )
}

function EmptyPagePreview({ background, orientation, template, items }: { items?: JournalDraftItem[]; background: string; orientation: JournalPageOrientation; template: JournalPageTemplateDefinition | null }) {
  const pageSize = getJournalPageSize(orientation)
  const width = orientation === 'landscape' ? 210 : 150
  const height = Math.round(width * pageSize.height / pageSize.width)
  return (
    <div
      className="relative mx-auto overflow-hidden rounded-xl border border-border-color shadow-[0_14px_28px_rgba(40,46,70,0.14)]"
      style={{ width, height, ...getPageBackground(background) }}
    >
      {template?.slots.map((templateSlot) => (
        <span
          key={templateSlot.id}
          className="absolute rounded-md border border-dashed border-accent/55 bg-bg-primary/25"
          style={{
            left: `${templateSlot.layout.x * 100}%`,
            top: `${templateSlot.layout.y * 100}%`,
            width: `${templateSlot.layout.width * 100}%`,
            height: `${templateSlot.layout.height * 100}%`,
            transform: `rotate(${templateSlot.layout.rotation}deg)`,
          }}
        />
      ))}
      {template && <TemplateDecorationPreview items={items} template={template} width={width} />}
    </div>
  )
}

function TemplateDecorationPreview({ template, width, items }: { items?: JournalDraftItem[]; template: JournalPageTemplateDefinition; width: number }) {
  const size = getJournalPageSize(template.preferredOrientation)
  const decorations = items?.filter(item => !item.staged && item.itemType === 'material') ??
    createTemplateDecorationItems(template, (() => { let i = 0; return () => `preview-${i++}` })())
  return <span className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ width: size.width, height: size.height, transform: `scale(${width / size.width})` }}>
    <ReportItems.Provider value={decorations}>
    {decorations.map(item => <span key={item.draftId} className="absolute" style={{ left: item.x, top: item.y, width: item.width, height: item.height, transform: `rotate(${item.rotation}deg)`, zIndex: item.zIndex }}><JournalDraftItemRenderer item={item} /></span>)}
    </ReportItems.Provider>
  </span>
}

const fieldClassName = 'min-w-0 rounded-xl border border-border-color bg-bg-primary px-3 py-2 text-sm text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft disabled:opacity-50'
