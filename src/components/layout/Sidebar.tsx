import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useLocation, useMatch } from 'react-router-dom'
import { ChevronDown, Pin, PinOff, FileText, Home, ImageIcon, Music2, Plus, Settings, Tag } from 'lucide-react'
import clsx from 'clsx'
import type { Oshi } from '../../types'
import { useI18n } from '../../i18n/useI18n'
import { useOshiStore } from '../../stores/oshiStore'
import { SIDEBAR_WIDTH, useSidebarStore } from '../../stores/sidebarStore'
import { MOTION_EASING, useMotionTiming } from '../features/themes/uiMotion'

interface OshiSpaceItem {
  to: string
  icon: typeof Home
  label: string
  end?: boolean
}

export function Sidebar() {
  const { t } = useI18n()
  const location = useLocation()
  const oshiId = useMatch('/oshis/:oshiId/*')?.params.oshiId
  const { oshis, fetchAll } = useOshiStore()
  const {
    pinned, setPinned,
    width,
    dragEnabled,
    setWidth,
    snapWidth,
  } = useSidebarStore()
  const [hovered, setHovered] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [collapsedId, setCollapsedId] = useState<string>()
  // Only the active group can be collapsed. Navigating to another oshi opens it.
  if (collapsedId && collapsedId !== oshiId) setCollapsedId(undefined)
  const dragStartRef = useRef<{ pointerX: number; width: number }>({ pointerX: 0, width: SIDEBAR_WIDTH.standard })

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  useEffect(() => {
    if (!dragging) return

    function handlePointerMove(event: PointerEvent) {
      const delta = event.clientX - dragStartRef.current.pointerX
      setWidth(dragStartRef.current.width + delta)
    }

    function handlePointerUp() {
      setDragging(false)
      snapWidth()
    }

    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerup', handlePointerUp)
    document.addEventListener('pointercancel', handlePointerUp)
    window.addEventListener('blur', handlePointerUp)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerup', handlePointerUp)
      document.removeEventListener('pointercancel', handlePointerUp)
      window.removeEventListener('blur', handlePointerUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [dragging, setWidth, snapWidth])

  const compact = !(pinned || hovered || keyboardFocus || dragging)
  const sidebarWidth = compact ? SIDEBAR_WIDTH.collapsed : width
  const PinIcon = pinned ? PinOff : Pin
  const pinLabel = t(pinned ? 'sidebar.unpin' : 'sidebar.pin')

  return (
    <div className="relative z-20 h-full shrink-0" style={{ width: pinned ? width : SIDEBAR_WIDTH.collapsed }}>
      <aside
        data-compact={compact}
        data-dragging={dragging}
        style={{
          width: sidebarWidth,
          '--rail-width': `${SIDEBAR_WIDTH.collapsed}px`,
          '--sidebar-width': `${width}px`,
        } as CSSProperties}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onFocusCapture={event => setKeyboardFocus(event.target.matches(':focus-visible'))}
        onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false) }}
        className={clsx('app-sidebar absolute inset-y-0 left-0 flex flex-col overflow-hidden border-r backdrop-blur-md [border-color:var(--color-shell-border)]',
          !pinned && !compact ? 'bg-bg-primary shadow-e3' : 'bg-bg-primary/60')}
      >
        <nav className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 py-4">
          <SidebarSection title={t('nav.myOshis')}>
            {oshis.map((oshi) => {
              const active = oshiId === oshi.id
              const expanded = active && collapsedId !== oshi.id
              return (
                <OshiNavGroup
                  key={oshi.id}
                  oshi={oshi}
                  expanded={expanded}
                  items={createOshiSpaceItems(oshi.id, t)}
                  pathname={location.pathname}
                  onToggle={active ? () => setCollapsedId(expanded ? oshi.id : undefined) : undefined}
                />
              )
            })}

            <SidebarLink to="/oshis" icon={Plus} label={t('nav.addOshi')} exactActive={location.pathname === '/oshis'} />
          </SidebarSection>
        </nav>

        <div className="shrink-0 border-t px-2 py-2.5 [border-color:var(--color-shell-border)]">
          <div className="space-y-1">
            <SidebarLink to="/" icon={Home} label={t('nav.home')} exactActive={location.pathname === '/'} />
            <SidebarLink to="/settings" icon={Settings} label={t('nav.settings')} exactActive={location.pathname.startsWith('/settings')} />
            <button
              type="button"
              title={pinLabel}
              aria-label={pinLabel}
              aria-pressed={pinned}
              onClick={() => setPinned(!pinned)}
              className="sidebar-row min-h-10 w-full rounded-xl py-2.5 text-left text-sm text-text-secondary transition-colors hover:bg-bg-secondary hover:text-text-primary"
            >
              <PinIcon size={19} className="shrink-0" />
              <span className="sidebar-label truncate">{pinLabel}</span>
            </button>
          </div>
        </div>

        {dragEnabled && !compact && (
          <button
            type="button"
            className={clsx(
              'absolute right-0 top-0 h-full w-2 cursor-col-resize bg-transparent transition-colors hover:bg-accent/25',
              dragging && 'bg-accent/40'
            )}
            onKeyDown={event => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              setWidth(width + (event.key === 'ArrowLeft' ? -1 : 1) * 48)
              snapWidth()
            }}
            title={t('sidebar.resize')}
            aria-label={t('sidebar.resize')}
            onPointerDown={(event) => {
              event.preventDefault()
              dragStartRef.current = { pointerX: event.clientX, width: sidebarWidth }
              setDragging(true)
            }}
          />
        )}
      </aside>
    </div>
  )
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1">
      <p className="sidebar-label whitespace-nowrap px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">{title}</p>
      <div className="space-y-1">{children}</div>
    </section>
  )
}

function OshiNavGroup({
  oshi,
  expanded,
  items,
  pathname,
  onToggle,
}: {
  oshi: Oshi
  expanded: boolean
  items: OshiSpaceItem[]
  pathname: string
  onToggle?: () => void
}) {
  const { t } = useI18n()
  const timing = useMotionTiming()
  const rowClass = clsx(
    'sidebar-row w-full min-w-0 rounded-xl py-2.5 text-left transition-colors hover:bg-bg-secondary/40',
    onToggle ? 'text-accent font-semibold' : 'text-text-secondary hover:text-text-primary'
  )
  const label = (
    <>
      <OshiAvatar name={oshi.name} avatar={oshi.avatar} color={oshi.color} />
      <span className="sidebar-label sidebar-name flex items-center gap-1">
        <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm leading-4">{oshi.name}</span>
        <ChevronDown size={14} className={clsx('shrink-0 text-text-muted transition-transform', !expanded && '-rotate-90')} />
      </span>
    </>
  )

  return (
    <div>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          className={rowClass}
          title={t(expanded ? 'nav.collapseSection' : 'nav.expandSection', { title: oshi.name })}
          aria-label={oshi.name}
          aria-expanded={expanded}
        >
          {label}
        </button>
      ) : (
        <Link to={`/oshis/${oshi.id}`} className={rowClass} title={oshi.name} aria-label={oshi.name}>
          {label}
        </Link>
      )}

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: timing.viewEnter, ease: MOTION_EASING.panel }}
            className="mt-1 overflow-hidden"
          >
            <div className="sidebar-entries grid min-w-0 grid-cols-1 gap-1 border-l border-border-color">
              {items.map((item) => {
                const isActive = pathname === item.to || (!item.end && pathname.startsWith(item.to))
                return (
                  <SidebarLink
                    key={item.to}
                    to={item.to}
                    icon={item.icon}
                    label={item.label}
                    exactActive={isActive}
                    iconSize={18}
                  />
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SidebarLink({
  to,
  icon: Icon,
  label,
  exactActive,
  iconSize = 20,
}: {
  to: string
  icon: typeof Home
  label: string
  exactActive: boolean
  iconSize?: number
}) {
  return (
    <Link
      to={to}
      aria-current={exactActive ? 'page' : undefined}
      aria-label={label}
      className={clsx(
        'sidebar-row min-h-10 min-w-0 rounded-xl py-2.5 text-sm transition-colors',
        exactActive
          ? 'bg-accent/10 font-semibold text-text-primary [&>svg]:text-accent'
          : 'text-text-secondary hover:bg-bg-secondary/40 hover:text-text-primary'
      )}
      title={label}
    >
      <Icon size={iconSize} className="shrink-0" />
      <span className="sidebar-label truncate">{label}</span>
    </Link>
  )
}

function createOshiSpaceItems(oshiId: string, t: ReturnType<typeof useI18n>['t']): OshiSpaceItem[] {
  return [
    { to: `/oshis/${oshiId}`, icon: Home, label: t('nav.overview'), end: true },
    { to: `/oshis/${oshiId}/notes`, icon: FileText, label: t('nav.notes') },
    { to: `/oshis/${oshiId}/illustrations`, icon: ImageIcon, label: t('nav.illustrations') },
    { to: `/oshis/${oshiId}/songs`, icon: Music2, label: t('nav.songs') },
    { to: `/oshis/${oshiId}/tags`, icon: Tag, label: t('nav.tags') },
  ]
}

function OshiAvatar({ name, avatar, color }: { name: string; avatar?: string; color?: string }) {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-white shadow-sm"
      style={{ backgroundColor: color || '#EC4899' }}
    >
      {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" /> : name.charAt(0).toUpperCase()}
    </span>
  )
}
