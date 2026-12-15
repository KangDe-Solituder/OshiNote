import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Heart } from 'lucide-react'
import clsx from 'clsx'
import { galleryLayout, masonryHeight, type GalleryMode } from '../../../features/illustrations/gallery'
import { formatDate, getOshiName } from '../../../features/illustrations/illustrationFormat'
import { useI18n } from '../../../i18n/useI18n'
import type { Illustration, Oshi } from '../../../types'
import { MasonryLayout } from '../../ui/MasonryLayout'
import { MediaImage } from '../../ui/MediaImage'
import { Pagination } from '../../ui/Pagination'

interface GalleryProps {
  illustrations: Illustration[]
  mode: GalleryMode
  oshis?: Oshi[]
  selectedId: string | null
  onSelect: (id: string) => void
  onToggleFavorite: (id: string) => void
}

export function IllustrationGallery({ illustrations, mode, oshis, ...actions }: GalleryProps) {
  const { t } = useI18n()
  const viewport = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0, rem: 16 })
  const [offset, setOffset] = useState(0)
  useLayoutEffect(() => {
    const element = viewport.current!
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const width = element.clientWidth
      const height = element.clientHeight
      setBounds(prev => prev.width === width && prev.height === height && prev.rem === rem
        ? prev : { width, height, rem })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { width, height, rem } = bounds
  const layout = useMemo(() => galleryLayout(width, height, rem, mode), [width, height, rem, mode])
  const heights = useMemo(() => mode === 'masonry'
    ? illustrations.map(item => masonryHeight(item, layout)) : [], [illustrations, layout, mode])
  const { columns, gap, size, rowHeight, itemWidth } = layout
  // Keep the anchor in view during intermediate sidebar/window resize steps.
  const anchor = Math.min(offset, Math.max(0, illustrations.length - 1))
  if (offset !== anchor) setOffset(anchor)
  const page = Math.floor(anchor / size) + 1
  const start = (page - 1) * size

  function renderItem(illustration: Illustration) {
    const oshiName = oshis && getOshiName(oshis, illustration.oshi_id, t('illustrations.noOshi'), t('illustrations.unknownOshi'))
    return <GalleryItem key={illustration.id} illustration={illustration} oshiName={oshiName} list={mode === 'list'} {...actions} />
  }

  return (
    <>
      <div
        ref={viewport}
        className={clsx('flex-1 overflow-x-hidden overflow-y-auto',
          mode === 'list' ? 'min-h-[4.25rem]' : 'min-h-[11rem]',
          mode === 'masonry' && '[scrollbar-gutter:stable] [overflow-anchor:none]')}
      >
        {width > 0 && height > 0 && (mode === 'masonry' ? (
          <MasonryLayout
            viewport={viewport} viewportHeight={height} columns={columns} itemWidth={itemWidth} gap={gap}
            heights={heights} itemKey={i => illustrations[i].id} renderItem={i => renderItem(illustrations[i])}
          />
        ) : (
          <div
            className="adaptive-image-grid grid"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: rowHeight, gap }}
          >
            {illustrations.slice(start, start + size).map(renderItem)}
          </div>
        ))}
      </div>
      {mode !== 'masonry' && (
        <Pagination allowJump page={page} pageSize={size} total={illustrations.length} setPage={next => {
          setOffset((next - 1) * size)
          viewport.current?.scrollTo(0, 0)
        }} />
      )}
    </>
  )
}

function GalleryItem({ illustration, oshiName, selectedId, onSelect, onToggleFavorite, list }:
  Pick<GalleryProps, 'selectedId' | 'onSelect' | 'onToggleFavorite'> & {
    illustration: Illustration; oshiName?: string; list: boolean
  }) {
  const { t } = useI18n()
  return list ? (
    <div
      className={clsx(
        'flex min-w-0 items-center gap-3 rounded-lg px-3 transition-colors hover:bg-bg-secondary',
        selectedId === illustration.id && 'bg-accent-soft/30'
      )}
    >
      <button type="button" onClick={() => onSelect(illustration.id)} className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-bg-tertiary">
        <MediaImage
          eager
          path={illustration.thumbnail_path || illustration.original_path}
          fallbackPath={illustration.original_path}
          alt={illustration.title || illustration.original_filename}
          className="h-full w-full object-cover"
          reserveHeight={false}
        />
      </button>
      <button type="button" onClick={() => onSelect(illustration.id)} className="min-w-0 flex-1 text-left">
        <p className="truncate text-sm font-semibold text-text-primary">{illustration.title || t('common.untitled')}</p>
        <p className="mt-0.5 truncate text-xs text-text-muted">{illustration.original_filename}</p>
      </button>
      {oshiName && <span className="hidden w-28 truncate text-xs text-text-muted md:block">{oshiName}</span>}
      <span className="image-list-artist w-28 truncate text-xs text-text-muted">{illustration.artist || t('common.unknownArtist')}</span>
      <span className="image-list-date inline-flex min-w-20 items-center gap-1.5 text-xs text-text-muted">
        <Calendar size={13} />
        {formatDate(illustration.date || illustration.created_at)}
      </span>
      <span className="shrink-0 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">
        {illustration.category === 'official' ? t('common.official') : t('common.fanart')}
      </span>
      <FavoriteIconButton illustration={illustration} onToggleFavorite={onToggleFavorite} />
    </div>
  ) : (
    <article
      className={clsx(
        'flex h-full flex-col overflow-hidden rounded-xl border bg-bg-card shadow-e1 transition-shadow hover:shadow-e2 hover:border-border-hover',
        selectedId === illustration.id ? 'border-accent ring-2 ring-accent-soft' : 'border-border-color'
      )}
    >
      <button type="button" onClick={() => onSelect(illustration.id)} className="block min-h-0 w-full flex-1 text-left">
        <div className="relative h-full bg-bg-tertiary">
          <MediaImage
            eager
            path={illustration.thumbnail_path || illustration.original_path}
            fallbackPath={illustration.original_path}
            alt={illustration.title || illustration.original_filename}
            className="h-full w-full object-cover"
            reserveHeight={false}
          />
          <span className={clsx(
            'absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur',
            illustration.category === 'official'
              ? 'bg-blue-50/85 text-blue-600'
              : 'bg-pink-50/85 text-pink-600'
          )}>
            {illustration.category === 'official' ? t('common.official') : t('common.fanart')}
          </span>
        </div>
      </button>
      <div className="h-[5.5rem] shrink-0 p-2.5">
        <div className="flex items-start gap-2">
          <button type="button" onClick={() => onSelect(illustration.id)} className="min-w-0 flex-1 text-left">
            <h2 className="line-clamp-1 text-xs font-semibold text-text-primary">{illustration.title || t('common.untitled')}</h2>
            {illustration.artist && (
              <p className="mt-1 line-clamp-1 text-xs text-text-muted">{t('common.byArtist', { artist: illustration.artist })}</p>
            )}
          </button>
          <FavoriteIconButton illustration={illustration} onToggleFavorite={onToggleFavorite} />
        </div>
        <div className="mt-2 flex items-center gap-1.5 whitespace-nowrap text-[0.6875rem] text-text-muted">
          {oshiName && <span title={oshiName} className="image-card-oshi max-w-[42%] truncate rounded-full bg-bg-tertiary px-1.5 py-0.5">{oshiName}</span>}
          <Calendar size={12} className="shrink-0" />
          <span>{formatDate(illustration.date || illustration.created_at)}</span>
          {illustration.tags.slice(0, oshiName ? 1 : 2).map((tag) => (
            <span key={tag} title={tag} className="image-card-tag min-w-0 truncate rounded-full bg-accent/10 px-1.5 py-0.5 text-accent">#{tag}</span>
          ))}
        </div>
      </div>
    </article>
  )
}

function FavoriteIconButton({ illustration, onToggleFavorite }: { illustration: Illustration; onToggleFavorite: (id: string) => void }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      onClick={() => onToggleFavorite(illustration.id)}
      className={clsx(
        'rounded-lg p-1.5 transition-colors',
        illustration.favorite ? 'text-pink-500' : 'text-text-muted hover:bg-bg-tertiary hover:text-pink-500'
      )}
      title={illustration.favorite ? t('illustrations.removeFavorite') : t('illustrations.favorite')}
    >
      <Heart size={16} fill={illustration.favorite ? 'currentColor' : 'none'} />
    </button>
  )
}
