import { create } from 'zustand'

export const SIDEBAR_WIDTH = {
  collapsed: 64,
  min: 160,
  standard: 200,
  wide: 248,
  max: 280,
} as const

const STORAGE_KEY = 'oshinote.sidebar'

interface Preferences {
  pinned: boolean
  width: number
  dragEnabled: boolean
  snapEnabled: boolean
  wideLayout: boolean
}

interface SidebarState extends Preferences {
  setPinned: (pinned: boolean) => void
  setWideLayout: (wide: boolean) => void
  setDragEnabled: (enabled: boolean) => void
  setSnapEnabled: (enabled: boolean) => void
  setWidth: (width: number) => void
  snapWidth: () => void
}

function clampWidth(width: number) {
  return Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, Math.round(width)))
}

function loadPreferences(): Preferences {
  let saved: Partial<Preferences> & { collapsed?: boolean } = {}
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    if (data && typeof data === 'object') saved = data
  } catch { /* Storage may be unavailable. */ }

  // Older builds represented the icon rail with either a flag or a narrow width.
  const width = typeof saved.width === 'number' ? saved.width : SIDEBAR_WIDTH.standard
  return {
    pinned: saved.pinned ?? (!saved.collapsed && width >= 132),
    width: width < 132 ? SIDEBAR_WIDTH.standard : clampWidth(width),
    dragEnabled: saved.dragEnabled !== false,
    snapEnabled: saved.snapEnabled !== false,
    wideLayout: saved.wideLayout !== false,
  }
}

export const useSidebarStore = create<SidebarState>((set, get) => {
  function save(change: Partial<Preferences>) {
    set(change)
    const { pinned, width, dragEnabled, snapEnabled, wideLayout } = get()
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ pinned, width, dragEnabled, snapEnabled, wideLayout }))
    } catch { /* Keep the session preferences even when storage is blocked. */ }
  }

  return {
    ...loadPreferences(),
    setPinned: pinned => save({ pinned }),
    setWideLayout: wideLayout => save({ wideLayout }),
    setDragEnabled: dragEnabled => save({ dragEnabled }),
    setSnapEnabled: snapEnabled => save({ snapEnabled }),
    setWidth: width => set({ width: clampWidth(width) }),
    snapWidth: () => {
      const { width, snapEnabled } = get()
      const stops = [SIDEBAR_WIDTH.min, SIDEBAR_WIDTH.standard, SIDEBAR_WIDTH.wide]
      save({ width: snapEnabled ? stops.reduce((best, stop) =>
        Math.abs(stop - width) < Math.abs(best - width) ? stop : best) : width })
    },
  }
})
