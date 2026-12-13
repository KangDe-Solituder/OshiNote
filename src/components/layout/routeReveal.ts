import { createContext, useContext, useLayoutEffect } from 'react'

// Only hold the first frame. Subsequent filters and pagination stay interactive.
export const REVEAL_BUDGET_MS = 120
export const RoutePending = createContext<((delta: number) => void) | null>(null)

export function useRoutePending(pending: boolean) {
  const change = useContext(RoutePending)
  useLayoutEffect(() => {
    if (!pending || !change) return
    change(1)
    return () => change(-1)
  }, [change, pending])
}
