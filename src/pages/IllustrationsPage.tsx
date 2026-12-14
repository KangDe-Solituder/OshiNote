import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePageTransition } from '../components/features/themes/uiMotion'
import { GalleryVerticalEnd, ImageIcon, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { PAGE_CONTENT_CLASS, PAGE_PREVIEW_HEADER_CLASS, PAGE_WIDE_FRAME_CLASS } from '../components/layout/pageShell'
import { IllustrationGallery } from '../components/features/illustrations/IllustrationGallery'
import { IllustrationTagFilter } from '../components/features/illustrations/IllustrationTagFilter'
import { useIllustrationGallery } from '../features/illustrations/useIllustrationGallery'
import type { IllustrationCategory } from '../types'
import {
  IllustrationCreateModal,
  IllustrationDetailDrawer,
} from './OshiIllustrationsPage'
import { useI18n } from '../i18n/useI18n'
import { SelectMenu } from '../components/ui/SelectMenu'
import { PageLoadingState } from '../components/ui/PageLoadingState'

type IllustrationCategoryFilter = 'all' | IllustrationCategory

export function IllustrationsPage() {
  const { t } = useI18n()
  const [oshiId, setOshiId] = useState('')
  const [category, setCategory] = useState<IllustrationCategoryFilter>('all')
  const [favorite, setFavorite] = useState(false)
  const pageTransition = usePageTransition()
  const {
    oshis, illustrations, query, setQuery, sort, setSort, viewMode, setViewMode, filterKey, tagFilter,
    initialLoading, showCreate, setShowCreate, selected, selectedId, setSelectedId,
    load, handleToggleFavorite, handleDelete, handleUpdate,
  } = useIllustrationGallery(
    oshiId, category === 'all' ? undefined : category, favorite, true
  )

  return (
    <div className="preview-content-area relative flex h-full min-h-0 flex-col overflow-hidden bg-bg-primary">
      <header className={PAGE_PREVIEW_HEADER_CLASS}>
        <div className="flex w-full items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold leading-8 text-text-primary">{t('illustrations.title')}</h1>
          </div>
          <Button onClick={() => setShowCreate(true)}>
            <Plus size={16} />
            {t('illustrations.add')}
          </Button>
        </div>
      </header>

      <main className={PAGE_CONTENT_CLASS}>
        <div className={`${PAGE_WIDE_FRAME_CLASS} flex h-full flex-col`}>
          <div className="mb-5 space-y-3 border-b border-border-color pb-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('illustrations.search')}
                  className="w-full rounded-xl border border-border-color bg-bg-secondary py-2.5 pl-9 pr-4 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
                />
              </div>
              <div className="flex rounded-xl bg-bg-secondary p-1">
                <IconToggle active={viewMode === 'masonry'} title={t('illustrations.masonryView')} onClick={() => setViewMode('masonry')}><GalleryVerticalEnd size={17} /></IconToggle>
                <IconToggle active={viewMode === 'grid'} title={t('illustrations.gridView')} onClick={() => setViewMode('grid')}><LayoutGrid size={17} /></IconToggle>
                <IconToggle active={viewMode === 'list'} title={t('illustrations.listView')} onClick={() => setViewMode('list')}><List size={17} /></IconToggle>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                value={oshiId}
                onChange={setOshiId}
                options={[
                  { value: '', label: t('notes.allOshis') },
                  { value: '__none', label: t('illustrations.noOshi') },
                  ...oshis.map((oshi) => ({ value: oshi.id, label: oshi.name })),
                ]}
                ariaLabel={t('notes.allOshis')}
                menuClassName="w-[220px]"
              />
              <SelectMenu
                value={category}
                onChange={(value) => setCategory(value as IllustrationCategoryFilter)}
                options={[
                  { value: 'all', label: t('illustrations.allCategories') },
                  { value: 'official', label: t('common.official') },
                  { value: 'fanart', label: t('common.fanart') },
                ]}
                ariaLabel={t('illustrations.allCategories')}
                menuClassName="w-[196px]"
              />
              <IllustrationTagFilter {...tagFilter} />
              <SelectMenu
                value={sort}
                onChange={(value) => setSort(value as typeof sort)}
                options={[
                  { value: 'newest', label: t('notes.newest') },
                  { value: 'oldest', label: t('notes.oldest') },
                  { value: 'title', label: t('illustrations.titleSort') },
                ]}
                ariaLabel={t('notes.newest')}
                menuClassName="w-[196px]"
              />
              <label className="inline-flex items-center gap-2 rounded-lg border border-border-color bg-bg-secondary px-3 py-2 text-sm text-text-secondary">
                <input type="checkbox" checked={favorite} onChange={(event) => setFavorite(event.target.checked)} />
                {t('common.favorites')}
              </label>
              <span className="ml-auto text-sm text-text-muted">{t('illustrations.count', { count: illustrations.length, plural: illustrations.length === 1 ? '' : 's' })}</span>
            </div>
          </div>

          <motion.div key={viewMode} {...pageTransition} className="flex min-h-0 flex-1 flex-col">
            {initialLoading ? (
              <PageLoadingState label={t('common.loading')} layout={viewMode === 'list' ? 'rows' : 'cards'} />
            ) : illustrations.length === 0 ? (
              <div className="py-20 text-center">
                <ImageIcon size={46} className="mx-auto mb-4 text-accent-soft" />
                <h2 className="text-lg font-semibold text-text-primary">{t('illustrations.empty.title')}</h2>
                <p className="mt-1 text-sm text-text-muted">{t('illustrations.empty.body')}</p>
                <Button className="mt-5" onClick={() => setShowCreate(true)}>
                  <Plus size={16} />
                  {t('illustrations.add')}
                </Button>
              </div>
            ) : (
              <IllustrationGallery
                key={filterKey}
                mode={viewMode}
                oshis={oshis}
                illustrations={illustrations}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onToggleFavorite={handleToggleFavorite}
              />
            )}
          </motion.div>
        </div>
      </main>

      <AnimatePresence>{showCreate && (
        <IllustrationCreateModal
          oshiId=""
          oshis={oshis}
          onClose={() => setShowCreate(false)}
          onCreated={async (created) => {
            setShowCreate(false)
            await load()
            setSelectedId(created.id)
          }}
        />
      )}</AnimatePresence>

      <AnimatePresence initial={false}>
        {selected && (
          <IllustrationDetailDrawer
            key={selected.id}
            illustration={selected}
            oshis={oshis}
            onClose={() => setSelectedId(null)}
            onUpdate={handleUpdate}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDelete}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function IconToggle({ active, title, onClick, children }: { active: boolean; title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={title} onClick={onClick} className={`rounded-lg p-2 transition-colors ${active ? 'bg-bg-primary text-accent shadow-sm' : 'text-text-muted hover:text-text-primary'}`}>
      {children}
    </button>
  )
}
