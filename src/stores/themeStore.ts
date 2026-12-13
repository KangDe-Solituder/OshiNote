import { queueAppearance, pendingAppearance, flushAppearance, setSettingsWriteReporter } from './settingsWriter'
import { create } from 'zustand'
import type { ThemeId, BackgroundFilters, UiMotionDuration, TextTone } from '../types'
import { getDb } from '../database'
import { migrateLegacyBackgroundDataUrl } from '../services/media/backgroundImage'
import { markStartup, readStartupTheme } from '../services/startup'

export type FontSize = 'small' | 'medium' | 'large'

const FONT_SIZE_MAP: Record<FontSize, string> = {
  small: '14px',
  medium: '16px',
  large: '18px',
}

export type ReflectionLayout = 'cards' | 'lines'

interface ThemeState {
  reflectionLayout: ReflectionLayout
  setReflectionLayout: (layout: ReflectionLayout) => void
  currentTheme: ThemeId
  glassEnabled: boolean
  customBackground: string | null
  backgroundFilters: BackgroundFilters
  themeHotkeys: Record<string, ThemeId>
  fontSize: FontSize
  uiMotionDuration: UiMotionDuration
  textTone: TextTone
  simpleMode: boolean
  persistenceError: string | null

  setTheme: (id: ThemeId) => void
  setGlassEnabled: (enabled: boolean) => void
  setCustomBackground: (path: string | null) => void
  setFilter: (key: keyof BackgroundFilters, value: number) => void
  setThemeHotkey: (key: string, themeId: ThemeId) => void
  setFontSize: (size: FontSize) => void
  setUiMotionDuration: (duration: UiMotionDuration) => void
  setTextTone: (tone: TextTone) => void
  setSimpleMode: (enabled: boolean) => void

  loadFromDB: () => Promise<void>
  persistToDB: () => Promise<void>
}

const DEFAULT_HOTKEYS: Record<string, ThemeId> = {
  'ctrl+1': 'warm-paper',
  'ctrl+2': 'pink-cozy',
  'ctrl+3': 'dark-night',
  'ctrl+4': 'soft-blue',
  'ctrl+5': 'sakura',
  'ctrl+6': 'rainy-cafe',
}

const LEGACY_DEFAULT_HOTKEYS: Record<string, ThemeId> = {
  'ctrl+1': 'pink-cozy',
  'ctrl+2': 'dark-night',
  'ctrl+3': 'soft-blue',
  'ctrl+4': 'sakura',
  'ctrl+5': 'rainy-cafe',
}

const VALID_THEMES: ThemeId[] = ['warm-paper', 'pink-cozy', 'dark-night', 'soft-blue', 'sakura', 'rainy-cafe']

function applyFontSize(size: FontSize) {
  document.documentElement.style.fontSize = FONT_SIZE_MAP[size]
}

function applyGlass(enabled: boolean) {
  document.documentElement.setAttribute('data-glass', enabled ? 'true' : 'false')
}

function applyTextTone(tone: TextTone) {
  document.documentElement.setAttribute('data-text-tone', tone)
}

function coerceTheme(value: string): { theme: ThemeId; glassEnabled?: boolean } {
  if (value === 'frosted-blue') return { theme: 'soft-blue', glassEnabled: true }
  if (VALID_THEMES.includes(value as ThemeId)) return { theme: value as ThemeId }
  return { theme: 'warm-paper' }
}

export function normalizeThemeHotkeys(value: unknown): { hotkeys: Record<string, ThemeId>; migrated: boolean } {
  if (!value || typeof value !== 'object') return { hotkeys: { ...DEFAULT_HOTKEYS }, migrated: false }
  const parsed = value as Record<string, string>
  const keys = Object.keys(parsed)
  const isLegacyDefaults = Object.entries(LEGACY_DEFAULT_HOTKEYS).every(([key, theme]) => parsed[key] === theme) &&
    keys.every((key) => key in LEGACY_DEFAULT_HOTKEYS || (key === 'ctrl+6' && parsed[key] === 'rainy-cafe'))
  if (isLegacyDefaults) return { hotkeys: { ...DEFAULT_HOTKEYS }, migrated: true }

  const hotkeys: Record<string, ThemeId> = { ...DEFAULT_HOTKEYS }
  for (const [key, theme] of Object.entries(parsed)) {
    const coerced = coerceTheme(theme)
    hotkeys[key] = coerced.theme
  }
  return { hotkeys, migrated: false }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  currentTheme: readStartupTheme() as ThemeId,
  glassEnabled: false,
  customBackground: null,
  backgroundFilters: { blur: 0, brightness: 100, opacity: 100, saturation: 100 },
  themeHotkeys: { ...DEFAULT_HOTKEYS },
  fontSize: 'medium',
  uiMotionDuration: 'normal',
  reflectionLayout: 'cards',
  setReflectionLayout: (layout) => {
    set({ reflectionLayout: layout })
    queueAppearance('reflectionLayout', layout)
  },
  textTone: 'colored',
  simpleMode: false,
  persistenceError: null,

  setSimpleMode: (enabled) => {
    set({ simpleMode: enabled })
    document.documentElement.dataset.simpleMode = String(enabled)
    queueAppearance('simpleMode', String(enabled))
  },

  setTheme: (id) => {
    set({ currentTheme: id })
    document.documentElement.setAttribute('data-theme', id)
    queueAppearance('theme', id)
  },

  setGlassEnabled: (enabled) => {
    set({ glassEnabled: enabled })
    applyGlass(enabled)
    queueAppearance('glassEnabled', String(enabled))
  },

  setCustomBackground: (path) => {
    set({ customBackground: path })
    queueAppearance('customBg', path || '')
  },

  setFilter: (key, value) => {
    set((s) => ({
      backgroundFilters: { ...s.backgroundFilters, [key]: value },
    }))
    queueAppearance('bgFilters', JSON.stringify(get().backgroundFilters))
  },

  setThemeHotkey: (key, themeId) => {
    set((s) => ({
      themeHotkeys: { ...s.themeHotkeys, [key]: themeId },
    }))
    queueAppearance('hotkeys', JSON.stringify(get().themeHotkeys))
  },

  setFontSize: (size) => {
    set({ fontSize: size })
    applyFontSize(size)
    queueAppearance('fontSize', size)
  },

  setUiMotionDuration: (duration) => {
    set({ uiMotionDuration: duration })
    queueAppearance('uiMotionDuration', duration)
  },

  setTextTone: (tone) => {
    set({ textTone: tone })
    applyTextTone(tone)
    queueAppearance('textTone', tone)
  },

  loadFromDB: async () => {
    try {
      const db = await getDb()
      const rows = await db.select<{ key: string; value: string }[]>(
        "SELECT key, value FROM settings WHERE key IN ('theme', 'glassEnabled', 'customBg', 'bgFilters', 'hotkeys', 'fontSize', 'uiMotionDuration', 'reflectionLayout', 'textTone', 'simpleMode')"
      )
      const merged = new Map(rows.map(row => [row.key, row.value]))
      for (const [key, value] of Object.entries(pendingAppearance())) merged.set(key, value)
      for (const [key, value] of merged) {
        const row = { key, value }
        switch (row.key) {
          case 'simpleMode':
            set({ simpleMode: row.value === 'true' })
            document.documentElement.dataset.simpleMode = String(row.value === 'true')
            break
          case 'theme':
            {
              const coerced = coerceTheme(row.value)
              const update: Partial<ThemeState> = { currentTheme: coerced.theme }
              if (coerced.glassEnabled !== undefined) {
                update.glassEnabled = coerced.glassEnabled
                applyGlass(coerced.glassEnabled)
              }
              set(update)
              document.documentElement.setAttribute('data-theme', coerced.theme)
            }
            break
          case 'glassEnabled':
            {
              const enabled = row.value === 'true'
              set({ glassEnabled: enabled })
              applyGlass(enabled)
            }
            break
          case 'customBg':
            {
              let value = row.value || null
              if (value && value.startsWith('data:')) {
                const migrated = await migrateLegacyBackgroundDataUrl(value)
                if (migrated) {
                  value = migrated
                  db.execute("UPDATE settings SET value = ? WHERE key = 'customBg'", [migrated]).catch(() => {})
                }
              }
              set({ customBackground: value })
            }
            break
          case 'bgFilters':
            try { set({ backgroundFilters: JSON.parse(row.value) }) } catch {
              // Ignore invalid saved settings.
            }
            break
          case 'hotkeys':
            try {
              const normalized = normalizeThemeHotkeys(JSON.parse(row.value))
              set({ themeHotkeys: normalized.hotkeys })
              if (normalized.migrated) {
                db.execute("UPDATE settings SET value = ? WHERE key = 'hotkeys'", [JSON.stringify(normalized.hotkeys)]).catch(() => {})
              }
            } catch {
              // Ignore invalid saved settings.
            }
            break
          case 'fontSize':
            if (row.value === 'small' || row.value === 'medium' || row.value === 'large') {
              set({ fontSize: row.value })
              applyFontSize(row.value)
            }
            break
          case 'reflectionLayout':
            set({ reflectionLayout: row.value === 'lines' ? 'lines' : 'cards' })
            break
          case 'uiMotionDuration':
            if (row.value === 'off' || row.value === 'fast' || row.value === 'normal' || row.value === 'slow') {
              set({ uiMotionDuration: row.value })
            }
            break
          case 'textTone':
            if (row.value === 'colored' || row.value === 'neutral') {
              set({ textTone: row.value })
              applyTextTone(row.value)
            }
            break
        }
      }
    } catch {
      // DB not ready yet
    } finally {
      void flushAppearance().catch(() => {})
      markStartup('theme-ready')
    }
  },

  persistToDB: flushAppearance,
}))
setSettingsWriteReporter(persistenceError => useThemeStore.setState({ persistenceError }))
