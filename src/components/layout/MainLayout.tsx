import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import { useLocation, useNavigationType, useOutlet, type Location } from 'react-router-dom'
import { useSidebarStore } from '../../stores/sidebarStore'
import { PageLoadingState } from '../ui/PageLoadingState'
import { REVEAL_BUDGET_MS, RoutePending } from './routeReveal'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { MOTION_EASING, MOTION_TIMING, useMotionTiming } from '../features/themes/uiMotion'
import { markStartup } from '../../services/startup'

const MAX_REMEMBERED_SCROLL_POSITIONS = 60
/** Stored against the scrollable distance so 1 always means the bottom edge. */
const scrollPositions = new Map<string, number>()

function scrollPositionKey(location: Location): string {
  // Selecting a heatmap day changes the query without leaving the overview.
  if (location.pathname === '/') return '/'
  return `${location.pathname}${location.search}`
}

function rememberScrollPosition(key: string, ratio: number) {
  if (scrollPositions.has(key)) scrollPositions.delete(key)
  scrollPositions.set(key, ratio)
  if (scrollPositions.size > MAX_REMEMBERED_SCROLL_POSITIONS) {
    const oldest = scrollPositions.keys().next().value
    if (oldest !== undefined) scrollPositions.delete(oldest)
  }
}

function scrollableDistance(element: HTMLElement): number {
  return Math.max(0, element.scrollHeight - element.clientHeight)
}

function readScrollRatio(element: HTMLElement): number {
  const distance = scrollableDistance(element)
  return distance > 0 ? element.scrollTop / distance : 0
}

function applyScrollRatio(element: HTMLElement, ratio: number) {
  element.scrollTop = Math.min(1, Math.max(0, ratio)) * scrollableDistance(element)
}

export function MainLayout() {
  useEffect(() => { markStartup('shell-mounted') }, [])
  const location = useLocation()
  const navigationType = useNavigationType()
  const outlet = useOutlet()
  const wideLayout = useSidebarStore(state => state.wideLayout)
  const sidebarWidth = useSidebarStore(state => state.width)
  const timing = useMotionTiming()
  const animateRoute = timing.routeEnter > 0

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-bg-primary/60">
      <TopBar />
      <div
        className="flex min-h-0 flex-1 overflow-hidden"
        style={{ '--sidebar-width': `${sidebarWidth}px` } as React.CSSProperties}
      >
        <Sidebar />
        <main data-layout={wideLayout ? 'wide' : 'centered'} className="app-main-container relative isolate min-h-0 min-w-0 flex-1 overflow-hidden">
          <AnimatePresence initial={false}>
            <RouteView
              key={location.pathname}
              location={location}
              navigationType={navigationType}
              animateRoute={animateRoute}
              timing={timing}
            >
              {outlet}
            </RouteView>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

function RouteView({
  location,
  navigationType,
  animateRoute,
  timing,
  children,
}: {
  location: Location
  navigationType: ReturnType<typeof useNavigationType>
  animateRoute: boolean
  timing: (typeof MOTION_TIMING)[keyof typeof MOTION_TIMING]
  children: React.ReactNode
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const positionKey = scrollPositionKey(location)
  const present = useIsPresent()
  const [pending, setPending] = useState(0)
  const [revealed, setRevealed] = useState(!animateRoute)
  const changePending = useCallback((delta: number) => setPending(n => n + delta), [])

  // Children register in layout effects, before this timer can reveal an
  // unmeasured grid. The deadline is independent of successive loading stages.
  useEffect(() => {
    if (revealed) return
    const deadline = window.setTimeout(() => setRevealed(true), REVEAL_BUDGET_MS)
    return () => window.clearTimeout(deadline)
  }, [revealed])
  useEffect(() => {
    if (revealed || pending) return
    const frame = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(frame)
  }, [pending, revealed])
  const visible = revealed || !animateRoute

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const saved = navigationType === 'POP' ? scrollPositions.get(positionKey) : undefined
    if (saved != null && saved > 0) {
      let stopped = false
      let frame = 0
      let stopTimer = 0

      const restore = () => {
        if (!stopped && scrollPositions.get(positionKey) === saved) applyScrollRatio(el, saved)
      }
      const scheduleRestore = () => {
        if (stopped) return
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(restore)
      }
      const resizeObserver = new ResizeObserver(scheduleRestore)
      resizeObserver.observe(el)
      const content = el.firstElementChild
      if (content instanceof HTMLElement) resizeObserver.observe(content)
      const mutationObserver = new MutationObserver(scheduleRestore)
      mutationObserver.observe(el, { childList: true, characterData: true, subtree: true })

      const stopRestoring = () => {
        if (stopped) return
        stopped = true
        cancelAnimationFrame(frame)
        window.clearTimeout(stopTimer)
        resizeObserver.disconnect()
        mutationObserver.disconnect()
        el.removeEventListener('wheel', stopRestoring)
        el.removeEventListener('touchstart', stopRestoring)
        el.removeEventListener('pointerdown', stopRestoring)
        window.removeEventListener('keydown', stopRestoring)
      }

      el.addEventListener('wheel', stopRestoring, { passive: true })
      el.addEventListener('touchstart', stopRestoring, { passive: true })
      el.addEventListener('pointerdown', stopRestoring)
      window.addEventListener('keydown', stopRestoring)
      stopTimer = window.setTimeout(stopRestoring, 2_000)
      restore()
      scheduleRestore()
      return stopRestoring
    }
    el.scrollTop = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionKey])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let frame = 0
    const remember = () => rememberScrollPosition(positionKey, readScrollRatio(el))
    const scheduleRemember = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(remember)
    }
    el.addEventListener('scroll', scheduleRemember, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('scroll', scheduleRemember)
      remember()
    }

  }, [positionKey])

  return (
    <motion.div
      ref={scrollRef}
      className="absolute inset-0 z-10 overflow-y-auto overflow-x-hidden bg-bg-primary"
      inert={!present}
      initial={animateRoute ? { opacity: 0 } : false}
      animate={{ opacity: visible ? 1 : 0, transition: { duration: timing.routeEnter, ease: MOTION_EASING.page } }}
      exit={animateRoute ? {
        opacity: 0,
        pointerEvents: 'none',
        transition: { delay: REVEAL_BUDGET_MS / 1000, duration: timing.routeExit, ease: MOTION_EASING.exit },
      } : undefined}
      style={{ contain: 'layout paint', pointerEvents: present && visible ? 'auto' : 'none' }}
    >
      <RoutePending.Provider value={visible ? null : changePending}>
        <Suspense fallback={<PageLoadingState label="Loading page" layout="detail" className="p-6" />}>
          {children}
        </Suspense>
      </RoutePending.Provider>
    </motion.div>
  )
}
