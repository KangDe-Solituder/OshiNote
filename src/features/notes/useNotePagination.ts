import { useCallback, useState } from 'react'
import type { ViewMode } from '../../types'

export function noteLayout(width: number, height: number, rem: number, mode: ViewMode) {
  const list = mode === 'list'
  const gap = (list ? 0.25 : 0.875) * rem
  const minHeight = (list ? 3.25 : 8.25) * rem
  const columns = list ? 1 : Math.max(1, Math.floor((width + gap) / (17.5 * rem + gap)))
  const rows = Math.max(1, Math.floor((height + gap) / (minHeight + gap)))
  const rowHeight = Math.max(minHeight, Math.min((list ? 3.75 : 9.75) * rem, (height + gap) / rows - gap))
  return { columns, gap, rowHeight, size: columns * rows }
}

// Retain the first item's absolute offset across resizes, including intermediate
// widths during a drag. Only an explicit page turn should change this anchor.
export function useNotePagination(mode: ViewMode, filterKey: string) {
  const [anchor, setAnchor] = useState({ filterKey, offset: 0 })
  if (anchor.filterKey !== filterKey) setAnchor({ filterKey, offset: 0 })
  const [capacity, setCapacity] = useState(0)
  const pageSize = mode === 'graph' ? 20 : capacity
  const page = mode === 'graph' || !pageSize ? 1 : Math.floor(anchor.offset / pageSize) + 1
  function setPage(next: number) {
    setAnchor({ filterKey, offset: (next - 1) * pageSize })
  }

  const viewportRef = useCallback((element: HTMLDivElement | null) => {
    if (!element || mode === 'graph') return
    let timer: number | undefined
    let initial = true
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const { columns, rowHeight, gap, size } = noteLayout(width, height, rem, mode)
      element.style.setProperty('--note-columns', String(columns))
      element.style.setProperty('--note-row', rowHeight + 'px')
      element.style.setProperty('--note-gap', gap + 'px')
      window.clearTimeout(timer)
      if (initial) setCapacity(size)
      else timer = window.setTimeout(() => setCapacity(size), 90)
      initial = false
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [mode])

  return { viewportRef, pageSize, page, setPage }
}
