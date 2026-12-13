import { UiHint } from '../components/ui/UiHint'
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { MediaImage } from '../components/ui/MediaImage'
import { removeCustomBackground, storeCustomBackground } from '../services/media/backgroundImage'
import { useThemeStore } from '../stores/themeStore'
import { useUpdateStore } from '../stores/updateStore'
import type { TextTone, ThemeId, UiMotionDuration } from '../types'
import { checkForUpdate, getCurrentAppVersion, installPendingUpdate, type UpdateInfo, type UpdateInstallProgress } from '../services/update/updateService'
import { Check, Palette, Database, Info, CircleHelp, ListFilter, Download, Loader2, RefreshCw, Sparkles, Trash2, Upload, Volume2 } from 'lucide-react'
import clsx from 'clsx'
import { LOCALE_OPTIONS } from '../i18n/translations'
import { useI18n } from '../i18n/useI18n'
import { useLanguageStore } from '../stores/languageStore'
import { SelectMenu } from '../components/ui/SelectMenu'
import { useSidebarStore } from '../stores/sidebarStore'
import { useStampSettingsStore } from '../stores/stampSettingsStore'
import { downloadStampFont, STAMP_FONT_DEFINITIONS, type StampFontDefinition, type StampFontId } from '../features/stamps/stampFonts'
import { useStampFontStore } from '../stores/stampFontStore'
import { MOTION_EASING, useMotionTiming } from '../components/features/themes/uiMotion'

const DataSettings = lazy(() => import('./ExportPage').then(module => ({ default: module.ExportPage })))
const tabs = [
  { id: 'preferences', label: 'settings.preferences', icon: Palette },
  { id: 'data', label: 'settings.data', icon: Database },
  { id: 'about', label: 'settings.about', icon: Info },
] as const

const THEMES: { id: ThemeId }[] = [
  { id: 'warm-paper' },
  { id: 'pink-cozy' },
  { id: 'dark-night' },
  { id: 'soft-blue' },
  { id: 'sakura' },
  { id: 'rainy-cafe' },
]

const UI_MOTION_OPTIONS: { value: UiMotionDuration }[] = [
  { value: 'off' },
  { value: 'fast' },
  { value: 'normal' },
  { value: 'slow' },
]

export function SettingsPage() {
  const { locale, t } = useI18n()
  const setLocale = useLanguageStore((s) => s.setLocale)
  const {
    currentTheme, setTheme,
    glassEnabled, setGlassEnabled,
    customBackground, setCustomBackground,
    backgroundFilters, setFilter,
    fontSize, setFontSize,
    uiMotionDuration, setUiMotionDuration,
    reflectionLayout, setReflectionLayout,
    textTone, setTextTone,
    simpleMode, setSimpleMode,
  } = useThemeStore()
  const { checkOnStartup, setCheckOnStartup, loadFromDB: loadUpdateSettings } = useUpdateStore()
  const { pinned, setPinned, wideLayout, setWideLayout, dragEnabled, snapEnabled, setDragEnabled, setSnapEnabled } = useSidebarStore()
  const stampSoundEnabled = useStampSettingsStore((s) => s.soundEnabled)
  const setStampSoundEnabled = useStampSettingsStore((s) => s.setSoundEnabled)
  const stampFontAvailability = useStampFontStore((s) => s.availability)
  const stampFontsChecked = useStampFontStore((s) => s.checked)
  const stampFontsChecking = useStampFontStore((s) => s.checking)
  const refreshStampFonts = useStampFontStore((s) => s.refresh)
  const [appVersion, setAppVersion] = useState('')
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'available' | 'none' | 'installing' | 'error'>('idle')
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null)
  const [updateError, setUpdateError] = useState('')
  const [updateProgress, setUpdateProgress] = useState<UpdateInstallProgress | null>(null)
  const [fontDownloadProgress, setFontDownloadProgress] = useState<Partial<Record<StampFontId, number | null>>>({})
  const [fontDownloadErrors, setFontDownloadErrors] = useState<Partial<Record<StampFontId, string>>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadUpdateSettings()
    getCurrentAppVersion().then(setAppVersion).catch(() => setAppVersion(''))
  }, [loadUpdateSettings])

  useEffect(() => {
    if (!stampFontsChecked && !stampFontsChecking) void refreshStampFonts()
  }, [refreshStampFonts, stampFontsChecked, stampFontsChecking])

  const handleCheckUpdate = async () => {
    setUpdateStatus('checking')
    setUpdateError('')
    setAvailableUpdate(null)
    try {
      const update = await checkForUpdate()
      if (update) {
        setAvailableUpdate(update)
        setUpdateStatus('available')
      } else {
        setUpdateStatus('none')
      }
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : t('settings.updateCheckError'))
      setUpdateStatus('error')
    }
  }

  const handleInstallUpdate = async () => {
    setUpdateStatus('installing')
    setUpdateError('')
    try {
      await installPendingUpdate(setUpdateProgress)
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : t('settings.updateInstallError'))
      setUpdateStatus('error')
    }
  }

  async function handleDownloadFont(font: StampFontDefinition) {
    setFontDownloadErrors((current) => ({ ...current, [font.id]: '' }))
    setFontDownloadProgress((current) => ({ ...current, [font.id]: null }))
    try {
      await downloadStampFont(font, (percent) => {
        setFontDownloadProgress((current) => ({ ...current, [font.id]: percent }))
      })
      await refreshStampFonts()
    } catch (error) {
      setFontDownloadErrors((current) => ({
        ...current,
        [font.id]: error instanceof Error ? error.message : t('settings.stampFontDownloadError'),
      }))
    } finally {
      setFontDownloadProgress((current) => {
        const next = { ...current }
        delete next[font.id]
        return next
      })
    }
  }

  const seconds = useMotionTiming().viewEnter
  const [params, setParams] = useSearchParams()
  const [lastTab] = useState(() => localStorage.getItem('oshinote.settingsTab'))
  const requested = params.get('tab') ?? lastTab
  const activeTab = tabs.find(tab => tab.id === requested)?.id ?? 'preferences'
  const [dataOpened, setDataOpened] = useState(activeTab === 'data')

  useEffect(() => {
    localStorage.setItem('oshinote.settingsTab', activeTab)
  }, [activeTab])

  return (
    <div className="settings-workspace">
      <nav className="settings-tabs" aria-label={t('settings.title')}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => {
              if (id === 'data') setDataOpened(true)
              setParams({ tab: id }, { replace: true })
            }}>
            <Icon size={17} />{t(label)}
            {activeTab === id && <motion.span layoutId="settings-indicator" className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-accent" transition={{ duration: seconds, ease: MOTION_EASING.page }} />}
          </button>
        ))}
      </nav>
      <div className="settings-scroll" hidden={activeTab !== 'preferences'}>
        <section className="preference-panel">
          <h2 title={t('settings.themeShortcut')}>{t('settings.visuals')}</h2>
          <div className="settings-options-grid theme-choices">
            {THEMES.map((theme) => (
              <button type="button" key={theme.id} aria-pressed={currentTheme === theme.id} onClick={() => setTheme(theme.id)} className={clsx(
                'flex min-w-0 flex-col rounded-lg text-left transition-colors',
                currentTheme === theme.id ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
              )}>
                <span aria-hidden="true" className="theme-sample w-full" data-theme={theme.id}>
                  <span /><span /><span />
                </span>
                <span className="flex w-full items-center justify-between gap-1 text-sm font-semibold">
                  {t(`settings.theme.${theme.id}.label`)}
                  {currentTheme === theme.id && <Check size={16} className="shrink-0 text-accent" />}
                </span>
                <UiHint as="span" className="block text-xs text-text-secondary">{t(`settings.theme.${theme.id}.description`)}</UiHint>
              </button>
            ))}
          </div>
          <div className="setting-rows mt-4 border-t border-border-color">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-text-primary">{t('settings.customBackground')}</p>
                <UiHint className="text-xs text-text-secondary">{t('settings.customBackgroundDescription')}</UiHint>
              </div>
              <div className="flex items-center gap-2">
                {customBackground && (
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-border-color bg-bg-secondary">
                    {customBackground.startsWith('data:') || customBackground.startsWith('blob:') ? (
                      <img
                        src={customBackground}
                        alt={t('settings.backgroundPreview')}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <MediaImage
                        path={customBackground}
                        alt={t('settings.backgroundPreview')}
                        className="w-full h-full object-cover"
                        reserveHeight={false}
                        eager
                      />
                    )}
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const input = e.currentTarget
                    const file = input.files?.[0]
                    if (!file) return
                    if (isTauri()) {
                      try {
                        setCustomBackground(await storeCustomBackground(file, customBackground))
                      } catch {
                        // Keep the current background when the file cannot be stored.
                      } finally {
                        input.value = ''
                      }
                      return
                    }
                    const reader = new FileReader()
                    reader.onload = () => setCustomBackground(String(reader.result))
                    reader.onerror = () => {
                      // Ignore read errors.
                    }
                    reader.readAsDataURL(file)
                    input.value = ''
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-border-color bg-bg-secondary text-text-secondary text-sm hover:text-accent hover:border-accent transition-colors flex items-center gap-1.5"
                >
                  <Upload size={14} />
                  {t('common.choose')}
                </button>
                {customBackground && (
                  <button
                    onClick={() => {
                      const previousBackground = customBackground
                      setCustomBackground(null)
                      void removeCustomBackground(previousBackground)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-50 transition-colors"
                    title={t('settings.removeBackground')}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {customBackground && (
              <div className="settings-pair">
                <FilterSlider
                  label={t('settings.blur')}
                  value={backgroundFilters.blur}
                  min={0}
                  max={20}
                  step={1}
                  unit="px"
                  onChange={(v) => setFilter('blur', v)}
                />
                <FilterSlider
                  label={t('settings.brightness')}
                  value={backgroundFilters.brightness}
                  min={50}
                  max={150}
                  step={5}
                  unit="%"
                  onChange={(v) => setFilter('brightness', v)}
                />
                <FilterSlider
                  label={t('settings.opacity')}
                  value={backgroundFilters.opacity}
                  min={20}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) => setFilter('opacity', v)}
                />
                <FilterSlider
                  label={t('settings.saturation')}
                  value={backgroundFilters.saturation}
                  min={0}
                  max={200}
                  step={5}
                  unit="%"
                  onChange={(v) => setFilter('saturation', v)}
                />
              </div>
            )}
            <AppearanceOption icon={<Sparkles size={20} />} title={t('settings.glassEffect')} description={t('settings.glassEffectDescription')} enabled={glassEnabled} onToggle={() => setGlassEnabled(!glassEnabled)} />
          </div>
        </section>

        <section className="preference-panel">
          <h2>{t('settings.layout')}</h2>
          <div className="flex items-center justify-between gap-3 border-b border-border-color pb-4">
            <div>
              <p className="text-sm font-medium">{t('settings.contentWidth')}</p>
              <UiHint className="text-xs text-text-secondary">{t('settings.contentWidthHint')}</UiHint>
            </div>
            <div role="group" aria-label={t('settings.contentWidth')} className="width-options">
              <button type="button" aria-pressed={wideLayout} onClick={() => setWideLayout(true)}>{t('settings.wide')}</button>
              <button type="button" aria-pressed={!wideLayout} onClick={() => setWideLayout(false)}>{t('settings.centered')}</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-color py-4">
            <div>
              <p className="text-sm font-medium">{t('reflections.layout')}</p>
              <UiHint className="text-xs text-text-secondary">{t('reflections.layoutHint')}</UiHint>
            </div>
            <div role="group" aria-label={t('reflections.layout')} className="width-options">
              {(['cards', 'lines'] as const).map(mode => <button type="button" key={mode}
                aria-pressed={reflectionLayout === mode} onClick={() => setReflectionLayout(mode)}>
                {t(`reflections.${mode}`)}
              </button>)}
            </div>
          </div>
          <div className="settings-pair">
            <div className="setting-rows">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">{t('settings.language')}</p>
                  <UiHint className="text-xs text-text-secondary">{t('settings.languageDescription')}</UiHint>
                </div>
                <SelectMenu
                  value={locale}
                  onChange={(value) => setLocale(value as typeof locale)}
                  options={LOCALE_OPTIONS.map((option) => ({ value: option.value, label: option.nativeLabel }))}
                  ariaLabel={t('settings.language')}
                  menuAlign="right"
                  menuClassName="w-[168px]"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">{t('settings.fontSize')}</p>
                  <UiHint className="text-xs text-text-secondary">{t('settings.fontSizeDescription')}</UiHint>
                </div>
                <SelectMenu
                  value={fontSize}
                  onChange={(value) => setFontSize(value as 'small' | 'medium' | 'large')}
                  options={[
                    { value: 'small', label: t('settings.font.small') },
                    { value: 'medium', label: t('settings.font.medium') },
                    { value: 'large', label: t('settings.font.large') },
                  ]}
                  ariaLabel={t('settings.fontSize')}
                  menuAlign="right"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">{t('settings.animationSpeed')}</p>
                  <UiHint className="text-xs text-text-secondary">{t('settings.animationSpeedDescription')}</UiHint>
                </div>
                <SelectMenu
                  value={uiMotionDuration}
                  onChange={(value) => setUiMotionDuration(value as UiMotionDuration)}
                  options={UI_MOTION_OPTIONS.map((option) => ({
                    value: option.value,
                    label: t(`settings.motion.${option.value}`),
                  }))}
                  ariaLabel={t('settings.animationSpeed')}
                  menuAlign="right"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">{t('settings.textTone')}</p>
                  <UiHint className="text-xs text-text-secondary">{t('settings.textToneDescription')}</UiHint>
                </div>
                <SelectMenu
                  value={textTone}
                  onChange={(value) => setTextTone(value as TextTone)}
                  options={[
                    { value: 'colored', label: t('settings.textTone.colored') },
                    { value: 'neutral', label: t('settings.textTone.neutral') },
                  ]}
                  ariaLabel={t('settings.textTone')}
                  menuAlign="right"
                />
              </div>
            </div>
            <div className="setting-rows">
              <AppearanceOption icon={<ListFilter size={17} />} title={t('settings.simpleMode')} help={t('settings.simpleModeHint')} enabled={simpleMode} onToggle={() => setSimpleMode(!simpleMode)} />
              <SettingToggle title={t('settings.pinned')} description={t('settings.pinnedHint')} enabled={pinned} onToggle={() => setPinned(!pinned)} />
              <SettingToggle
                title={t('settings.sidebarDrag')}
                description={t('settings.sidebarDragDescription')}
                enabled={dragEnabled}
                onToggle={() => setDragEnabled(!dragEnabled)}
              />
              <SettingToggle
                title={t('settings.sidebarSnap')}
                description={t('settings.sidebarSnapDescription')}
                enabled={snapEnabled}
                onToggle={() => setSnapEnabled(!snapEnabled)}
              />
            </div>
          </div>
        </section>

        <section className="preference-panel">
          <h2 className="mb-4 text-lg font-semibold">{t('templates.type.stamp')}</h2>
          <AppearanceOption icon={<Volume2 size={20} />} title={t('settings.stampSound')} description={t('settings.stampSoundDescription')} enabled={stampSoundEnabled} onToggle={() => setStampSoundEnabled(!stampSoundEnabled)} />
          <div className="mt-4 border-t border-border-color pt-4">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">{t('settings.stampFonts')}</h3>
                <UiHint className="mt-1 text-sm text-text-muted">{t('settings.stampFontsDescription')}</UiHint>
              </div>
              <button
                type="button"
                onClick={() => void refreshStampFonts()}
                disabled={stampFontsChecking}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border-color bg-bg-secondary px-3 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw size={15} className={clsx(stampFontsChecking && 'animate-spin')} />
                {stampFontsChecking ? t('settings.stampFontsChecking') : t('settings.stampFontsCheck')}
              </button>
            </div>
            <div className="stamp-font-list">
              {STAMP_FONT_DEFINITIONS.map((font) => (
                <StampFontRow
                  key={font.id}
                  font={font}
                  available={stampFontAvailability[font.id]}
                  downloadProgress={fontDownloadProgress[font.id]}
                  downloadError={fontDownloadErrors[font.id] || ''}
                  onDownload={() => void handleDownloadFont(font)}
                />
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Keep sync progress and any pending restore alive between tabs. */}
      <div className="settings-scroll" hidden={activeTab !== 'data'}>
        {(dataOpened || activeTab === 'data') && (
          <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
            <DataSettings />
          </Suspense>
        )}
      </div>

      <div className="settings-scroll" hidden={activeTab !== 'about'}>
        <section className="preference-panel space-y-5">
          <h2>OshiNote</h2>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-text-primary">{t('settings.checkOnStartup')}</p>
              <UiHint className="text-xs text-text-secondary">{t('settings.checkOnStartupDescription')}</UiHint>
            </div>
            <button
              onClick={() => setCheckOnStartup(!checkOnStartup)}
              className="shrink-0"
              role="switch"
              aria-checked={checkOnStartup}
              aria-label={t('settings.toggleStartupUpdates')}
            >
              <ToggleSwitch enabled={checkOnStartup} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-border-color pt-4">
            <div>
              <p className="text-sm font-medium text-text-primary">{t('settings.currentVersion')}</p>
              <p className="text-xs text-text-secondary">{appVersion ? t('settings.versionLabel', { version: appVersion }) : t('settings.versionUnavailable')}</p>
            </div>
            <button
              onClick={handleCheckUpdate}
              disabled={updateStatus === 'checking' || updateStatus === 'installing'}
              className="inline-flex items-center gap-2 rounded-lg border border-border-color bg-bg-secondary px-3 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={15} className={clsx(updateStatus === 'checking' && 'animate-spin')} />
              {updateStatus === 'checking' ? t('settings.checking') : t('settings.checkNow')}
            </button>
          </div>

          {updateStatus === 'none' && (
            <p className="rounded-xl border border-border-color bg-bg-secondary px-4 py-3 text-sm text-text-secondary">
              {t('settings.latestVersion')}
            </p>
          )}

          {(updateStatus === 'available' || updateStatus === 'installing') && availableUpdate && (
            <div className="rounded-xl border border-accent/20 bg-accent/5 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-text-primary">{t('settings.updateAvailable', { version: availableUpdate.version })}</p>
                  <p className="mt-1 text-xs text-text-secondary">{t('settings.currentVersionInline', { version: availableUpdate.currentVersion || appVersion })}</p>
                </div>
                <button
                  onClick={handleInstallUpdate}
                  disabled={updateStatus === 'installing'}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download size={15} />
                  {updateStatus === 'installing' ? t('settings.installing') : t('settings.update')}
                </button>
              </div>
              {availableUpdate.body && (
                <p className="mt-3 max-h-20 overflow-hidden whitespace-pre-line text-xs text-text-secondary">{availableUpdate.body}</p>
              )}
              {updateStatus === 'installing' && (
                <div className="mt-4">
                  <div className="h-1.5 overflow-hidden rounded-full bg-bg-tertiary">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${updateProgress?.percent ?? 12}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-text-secondary">
                    {updateProgress?.percent ? t('settings.downloadingProgress', { percent: updateProgress.percent }) : t('settings.downloading')}
                  </p>
                </div>
              )}
            </div>
          )}

          {updateStatus === 'error' && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {updateError}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

function StampFontRow({
  font,
  available,
  downloadProgress,
  downloadError,
  onDownload,
}: {
  font: StampFontDefinition
  available: boolean
  downloadProgress?: number | null
  downloadError: string
  onDownload: () => void
}) {
  const { t } = useI18n()
  const downloading = downloadProgress !== undefined
  return (
    <div className="min-w-0 py-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-text-primary">{t(font.labelKey as never)}</p>
            <span
              className={clsx(
                'rounded-full px-2 py-0.5 text-[11px] font-medium',
                available ? 'bg-green-500/12 text-green-500' : 'bg-amber-500/12 text-amber-500'
              )}
            >
              {available ? t('settings.stampFontAvailable') : t('settings.stampFontMissing')}
            </span>
          </div>
          <UiHint className="mt-1 text-xs text-text-secondary">{t(font.descriptionKey as never)}</UiHint>
        </div>
        <button
          type="button"
          title={t('settings.stampFontSavePath', { path: font.appDataPath })}
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border-color bg-bg-primary px-3 py-1.5 text-sm font-medium text-text-secondary transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {downloading
            ? downloadProgress
              ? t('settings.stampFontDownloadingProgress', { percent: downloadProgress })
              : t('settings.stampFontDownloading')
            : t(available ? 'settings.redownload' : 'settings.stampFontDownload')}
        </button>
      </div>
      {downloading && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg-tertiary">
          <div
            className={clsx(
              'h-full rounded-full bg-accent transition-all',
              downloadProgress == null && 'w-1/3 animate-pulse'
            )}
            style={downloadProgress == null ? undefined : { width: `${downloadProgress}%` }}
          />
        </div>
      )}
      {downloadError && <p className="mt-2 text-xs text-red-400">{downloadError}</p>}
    </div>
  )
}

function FilterSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="w-24 shrink-0">
        <p className="text-sm font-medium text-text-primary">{label}</p>
      </div>
      <div className="flex-1 flex items-center gap-3">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 h-1.5 rounded-full appearance-none bg-bg-tertiary cursor-pointer accent-accent"
        />
        <span className="text-xs text-text-secondary w-12 text-right tabular-nums">
          {value}{unit}
        </span>
      </div>
    </div>
  )
}

function SettingToggle({
  title,
  description,
  enabled,
  onToggle,
}: {
  title: string
  description: string
  enabled: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={title}
      role="switch"
      aria-checked={enabled}
      className="flex w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-sm font-medium text-text-primary">{title}</span>
        <UiHint as="span" className="block text-xs text-text-secondary">{description}</UiHint>
      </span>
      <ToggleSwitch enabled={enabled} />
    </button>
  )
}

function ToggleSwitch({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={clsx(
        'relative block shrink-0 h-[24px] w-[44px] rounded-full transition-colors',
        enabled ? 'bg-accent' : 'bg-bg-tertiary'
      )}
    >
      <span
        className={clsx(
          'absolute left-[2px] top-[2px] h-[20px] w-[20px] rounded-full bg-white shadow transition-transform',
          enabled && 'translate-x-[20px]'
        )}
      />
    </span>
  )
}

function AppearanceOption({ icon, title, description, help, enabled, onToggle }: {
  icon: ReactNode; title: string; description?: string; help?: string; enabled: boolean; onToggle: () => void
}) {
  const helpId = useId()
  return <div className="relative flex items-center gap-2 text-sm">
    <button type="button" role="switch" aria-checked={enabled} aria-label={title} onClick={onToggle} className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" />
    <span className="pointer-events-none relative flex shrink-0 items-center justify-center text-text-secondary">{icon}</span>
    <span className="pointer-events-none relative min-w-0 flex-1">
      <span className="flex items-center gap-1 font-medium text-text-primary">
        {title}
        {help && <span className="group pointer-events-auto relative inline-flex shrink-0">
          <button type="button" aria-label={`${title} — ${help}`} aria-describedby={helpId} className="rounded-full p-1 text-text-muted hover:text-accent focus-visible:ring-2 focus-visible:ring-accent"><CircleHelp size={16} /></button>
          <span id={helpId} role="tooltip" className="invisible pointer-events-none absolute left-1/2 -translate-x-1/2 top-full z-10 mt-2 w-56 max-w-[70vw] rounded-lg border border-border-color bg-bg-primary p-3 text-xs font-normal leading-relaxed text-text-primary shadow-lg group-hover:visible group-focus-within:visible">{help}</span>
        </span>}
      </span>
      {description && <UiHint as="span" className="block text-xs text-text-secondary">{description}</UiHint>}
    </span>
    <span data-appearance-switch className="pointer-events-none relative shrink-0"><ToggleSwitch enabled={enabled} /></span>
  </div>
}
