import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'
import { calculateMasonryLayout, masonryWindow } from './masonryLayoutGeometry'

interface MasonryLayoutProps {
  viewport: RefObject<HTMLDivElement | null>
  viewportHeight: number
  heights: number[]
  columns: number
  itemWidth: number
  gap: number
  itemKey: (index: number) => string
  renderItem: (index: number) => ReactNode
}

export function MasonryLayout({
  viewport, viewportHeight, heights, columns, itemWidth, gap, itemKey, renderItem,
}: MasonryLayoutProps) {
  const { positions, height } = useMemo(
    () => calculateMasonryLayout(heights, columns, itemWidth, gap),
    [heights, columns, itemWidth, gap]
  )
  // Advance in quarter-screen increments instead of updating every pixel.
  const step = Math.max(1, Math.ceil(viewportHeight / 4))
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    const update = () => setTop(Math.floor(element.scrollTop / step) * step)
    update()
    element.addEventListener('scroll', update, { passive: true })
    return () => element.removeEventListener('scroll', update)
  }, [viewport, step, height])

  const visible = masonryWindow(positions, heights, top - 2 * step, top + viewportHeight + 3 * step)
  return (
    <div className="relative adaptive-image-grid" style={{ height }}>
      {visible.map(index => (
        <div key={itemKey(index)} className="absolute" style={{
          left: positions[index].x, top: positions[index].y, width: itemWidth, height: heights[index],
        }}>
          {renderItem(index)}
        </div>
      ))}
    </div>
  )
}
