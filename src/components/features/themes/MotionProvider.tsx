import { useLayoutEffect, type ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import { MOTION_EASING, useMotionTiming } from './uiMotion'

export function MotionProvider({ children }: { children: ReactNode }) {
  const timing = useMotionTiming()

  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--ui-motion-duration', `${timing.micro}s`)
    root.style.setProperty('--ui-panel-duration', `${timing.panel}s`)
    root.style.setProperty('--ui-view-duration', `${timing.viewEnter}s`)
    root.style.setProperty('--ui-panel-ease', `cubic-bezier(${MOTION_EASING.panel.join(',')})`)
    root.dataset.uiMotion = timing.micro === 0 ? 'off' : 'on'
  }, [timing])

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: timing.micro, ease: MOTION_EASING.enter }}>
      {children}
    </MotionConfig>
  )
}
