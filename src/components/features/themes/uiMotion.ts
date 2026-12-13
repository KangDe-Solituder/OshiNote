import { useThemeStore } from '../../../stores/themeStore'
import type { UiMotionDuration } from '../../../types'
import { useReducedMotion } from 'framer-motion'

export const MOTION_EASING = {
  enter: [0.16, 1, 0.3, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
  panel: [0.3, 0.05, 0.2, 1] as const,
  page: [0.22, 1, 0.36, 1] as const,
  standard: [0.2, 0, 0, 1] as const,
}

interface MotionTiming {
  micro: number
  panel: number
  viewEnter: number
  viewExit: number
  routeEnter: number
  routeExit: number
}

export const MOTION_TIMING: Record<UiMotionDuration, MotionTiming> = {
  off: { micro: 0, panel: 0, viewEnter: 0, viewExit: 0, routeEnter: 0, routeExit: 0 },
  fast: { micro: 0.07, panel: 0.16, viewEnter: 0.12, viewExit: 0.065, routeEnter: 0.16, routeExit: 0.1 },
  normal: { micro: 0.13, panel: 0.27, viewEnter: 0.2, viewExit: 0.105, routeEnter: 0.24, routeExit: 0.14 },
  slow: { micro: 0.22, panel: 0.46, viewEnter: 0.34, viewExit: 0.19, routeEnter: 0.38, routeExit: 0.22 },
}

export function useUiMotionSeconds(): number {
  return useMotionTiming().micro
}

export function useMotionTiming(): MotionTiming {
  const uiMotionDuration = useThemeStore((s) => s.uiMotionDuration)
  const reducedMotion = useReducedMotion()
  return MOTION_TIMING[reducedMotion ? 'off' : uiMotionDuration]
}

export function usePageTransition() {
  const timing = useMotionTiming()
  return {
    initial: timing.viewEnter ? { opacity: 0 } : false as const,
    animate: { opacity: 1, transition: { duration: timing.viewEnter, ease: MOTION_EASING.page } },
    exit: { opacity: 0, transition: { duration: timing.viewExit, ease: MOTION_EASING.exit } },
  }
}

export function usePanelTransition() {
  const duration = useMotionTiming().panel
  return {
    initial: { opacity: 0, y: duration === 0 ? 0 : -6, height: 0 },
    animate: { opacity: 1, y: 0, height: 'auto' },
    exit: { opacity: 0, y: duration === 0 ? 0 : -6, height: 0 },
    transition: { duration, ease: MOTION_EASING.panel },
  }
}

export function usePopoverTransition() {
  const duration = useMotionTiming().viewEnter
  return {
    initial: { opacity: 0, scale: duration === 0 ? 1 : 0.98 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: duration === 0 ? 1 : 0.98 },
    transition: { duration, ease: 'easeOut' as const },
  }
}
