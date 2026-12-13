import type Database from '@tauri-apps/plugin-sql'
import { describe, expect, it, vi } from 'vitest'
import * as database from '../database'
import { normalizeThemeHotkeys, useThemeStore } from './themeStore'

it('persists the reflection layout and falls back to cards on invalid values', async () => {
  const execute = vi.fn().mockResolvedValue(undefined)
  const select = vi.fn()
  const mock = vi.spyOn(database, 'getDb').mockResolvedValue({ execute, select } as unknown as Database)
  try {
    const store = useThemeStore.getState()
    expect(store.reflectionLayout).toBe('cards')
    store.setReflectionLayout('lines')
    await store.persistToDB()
    expect(execute).toHaveBeenCalledWith(expect.stringContaining('settings'), ['reflectionLayout', 'lines'])
    useThemeStore.setState({ reflectionLayout: 'cards' })
    select.mockResolvedValueOnce([{ key: 'reflectionLayout', value: 'lines' }])
    await store.loadFromDB()
    expect(select).toHaveBeenCalledWith(expect.stringContaining('reflectionLayout'))
    expect(useThemeStore.getState().reflectionLayout).toBe('lines')
    select.mockResolvedValueOnce([{ key: 'reflectionLayout', value: 'unknown' }])
    await store.loadFromDB()
    expect(useThemeStore.getState().reflectionLayout).toBe('cards')
  } finally {
    mock.mockRestore()
    useThemeStore.setState({ reflectionLayout: 'cards' })
  }
})

const CURRENT_DEFAULTS = {
  'ctrl+1': 'warm-paper',
  'ctrl+2': 'pink-cozy',
  'ctrl+3': 'dark-night',
  'ctrl+4': 'soft-blue',
  'ctrl+5': 'sakura',
  'ctrl+6': 'rainy-cafe',
}

describe('normalizeThemeHotkeys', () => {
  it('migrates the previous five-theme default mapping', () => {
    const result = normalizeThemeHotkeys({
      'ctrl+1': 'pink-cozy',
      'ctrl+2': 'dark-night',
      'ctrl+3': 'soft-blue',
      'ctrl+4': 'sakura',
      'ctrl+5': 'rainy-cafe',
    })

    expect(result).toEqual({ hotkeys: CURRENT_DEFAULTS, migrated: true })
  })

  it('also migrates the partially persisted mapping from the new branch', () => {
    const result = normalizeThemeHotkeys({
      'ctrl+1': 'pink-cozy',
      'ctrl+2': 'dark-night',
      'ctrl+3': 'soft-blue',
      'ctrl+4': 'sakura',
      'ctrl+5': 'rainy-cafe',
      'ctrl+6': 'rainy-cafe',
    })

    expect(result).toEqual({ hotkeys: CURRENT_DEFAULTS, migrated: true })
  })

  it('preserves a custom mapping while filling missing defaults', () => {
    const result = normalizeThemeHotkeys({ 'ctrl+1': 'dark-night' })

    expect(result.migrated).toBe(false)
    expect(result.hotkeys).toEqual({ ...CURRENT_DEFAULTS, 'ctrl+1': 'dark-night' })
  })
})
