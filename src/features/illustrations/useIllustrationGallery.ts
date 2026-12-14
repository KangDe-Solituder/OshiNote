import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../i18n/useI18n'
import type { Illustration, IllustrationCategory, IllustrationSort, Oshi, UpdateIllustrationInput } from '../../types'
import { fetchAllOshis } from '../oshis/oshiService'
import { deleteIllustration, fetchIllustrations, toggleIllustrationFavorite, updateIllustration } from './illustrationService'
import { filterIllustrations, galleryTags, scopeIllustrations, type GalleryMode } from './gallery'

export function useIllustrationGallery(oshiId: string, category?: IllustrationCategory, favorites = false, global = false) {
  const { t } = useI18n()
  const [oshis, setOshis] = useState<Oshi[]>([])
  const [rows, setRows] = useState<Illustration[]>([])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<IllustrationSort>('newest')
  const [viewMode, setViewMode] = useState<GalleryMode>(global ? 'grid' : 'masonry')
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const request = useRef(0)
  const sourceId = global ? undefined : oshiId
  const load = useCallback(async () => {
    const id = ++request.current
    setLoading(true)
    try {
      const [oshiRows, items] = await Promise.all([fetchAllOshis(), fetchIllustrations({ oshiId: sourceId, sort })])
      if (id !== request.current) return
      setOshis(oshiRows)
      setRows(items)
      setSelectedId(current => current && items.some(row => row.id === current) ? current : null)
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [sourceId, sort])

  useEffect(() => {
    load()
  }, [load])

  // Only metadata is filtered here. The gallery mounts and resolves media separately.
  const scoped = useMemo(() => scopeIllustrations(rows, oshiId, category, favorites), [rows, oshiId, category, favorites])
  const tags = useMemo(() => galleryTags(scoped), [scoped])
  const scope = JSON.stringify([oshiId, category, favorites])
  const [selection, setSelection] = useState<{ scope: string; values: string[] }>({ scope, values: [] })
  const activeTags = useMemo(() => selection.scope === scope
    ? selection.values.filter(value => tags.some(item => item.tag === value)) : [], [selection, scope, tags])
  if (selection.scope !== scope || activeTags.length !== selection.values.length) {
    setSelection({ scope, values: activeTags })
  }
  const illustrations = useMemo(() => filterIllustrations(scoped, activeTags, query), [scoped, activeTags, query])
  const selected = scoped.find(row => row.id === selectedId)
  // An edit can move the open image to another category. Don't reopen it
  // automatically when the user later visits that category.
  if (selectedId && !selected) setSelectedId(null)
  const filterKey = JSON.stringify([scope, query, activeTags, sort, viewMode])

  async function handleToggleFavorite(id: string) {
    await toggleIllustrationFavorite(id)
    setRows(current => current.map(row => row.id === id ? { ...row, favorite: !row.favorite } : row))
    if (favorites) setSelectedId(current => current === id ? null : current)
  }

  async function handleDelete(illustration: Illustration) {
    if (!confirm(t('illustrations.delete.confirm', { title: illustration.title || t('common.untitled') }))) return
    await deleteIllustration(illustration.id)
    setSelectedId(null)
    setRows(current => current.filter(row => row.id !== illustration.id))
  }

  async function handleUpdate(id: string, input: UpdateIllustrationInput) {
    await updateIllustration(id, input)
    await load()
  }

  return {
    oshis, illustrations, query, setQuery, sort, setSort, viewMode, setViewMode, filterKey,
    tagFilter: { tags, value: activeTags, onChange: (values: string[]) => setSelection({ scope, values }) },
    initialLoading: loading && !rows.length, showCreate, setShowCreate, selected, selectedId, setSelectedId,
    load, handleToggleFavorite, handleDelete, handleUpdate,
  }
}
