import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('restores the legacy rail as unpinned without losing its expanded width', async () => {
  let saved = JSON.stringify({ collapsed: true, width: 248, snapEnabled: false })
  vi.stubGlobal('localStorage', { getItem: () => saved, setItem: (_: string, value: string) => { saved = value } })
  const { useSidebarStore } = await import('./sidebarStore')
  expect(useSidebarStore.getState()).toMatchObject({ pinned: false, width: 248, wideLayout: true })
  const controls = useSidebarStore.getState()
  controls.setPinned(true)
  controls.setWideLayout(false)
  controls.setWidth(230)
  controls.snapWidth()
  vi.resetModules()
  const reloaded = await import('./sidebarStore')
  expect(reloaded.useSidebarStore.getState()).toMatchObject({ pinned: true, width: 230, snapEnabled: false, wideLayout: false })
})

it('keeps pinning independent from drag and snap preferences', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() })
  const { useSidebarStore } = await import('./sidebarStore')
  const controls = useSidebarStore.getState()
  expect(controls).toMatchObject({ pinned: true, wideLayout: true })
  controls.setPinned(false)
  controls.setWidth(198)
  controls.snapWidth()
  expect(useSidebarStore.getState()).toMatchObject({ width: 200, pinned: false })
})
