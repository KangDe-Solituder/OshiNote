import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import type { Song } from '../../../features/songs/songbook'
import { sheetLayout, type SheetMode } from '../../../features/songs/posterLayout'
import { useI18n } from '../../../i18n/useI18n'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'

interface Preview { blob: Blob; url: string }

async function saveSheet(preview: Preview, filename: string) {
  if (isTauri()) {
    const path = await save({ defaultPath: filename, filters: [{ name: 'PNG', extensions: ['png'] }] })
    if (path) await writeFile(path, new Uint8Array(await preview.blob.arrayBuffer()))
    return !!path
  }
  const link = document.createElement('a')
  link.href = preview.url
  link.download = filename
  link.click()
  return true
}

export function SongPosterDialog({ name, songs, close }: { name: string; songs: Song[]; close: () => void }) {
  const { t } = useI18n()
  const [mode, setMode] = useState<SheetMode>('poster')
  const [page, setPage] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [image, setImage] = useState<Preview>()
  const { pages } = sheetLayout(songs.length, mode, page)
  useEffect(() => {
    let current = true
    let url = ''
    setFailed(false)
    setImage(undefined)
    import('../../../features/songs/sakuraPoster').then(async ({ renderSongSheet }) => {
      if (!current) return
      const blob = await renderSongSheet(name, songs, mode, page)
      if (!current) return
      url = URL.createObjectURL(blob)
      setImage({ blob, url })
    }).catch(() => { if (current) setFailed(true) })
    return () => {
      current = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [mode, name, page, songs])

  async function download() {
    if (!image || saving) return
    setSaving(true)
    setFailed(false)
    const suffix = (mode === 'poster' ? 'A3' : 'A4') + (pages > 1 ? '-' + String(page + 1).padStart(2, '0') : '')
    try {
      const saved = await saveSheet(image, name.replace(/[<>:"/\\|?*]/g, '_') + '_歌枠リスト_桜_' + suffix + '.png')
      if (saved && pages === 1) close()
    } catch { setFailed(true) }
    finally { setSaving(false) }
  }

  return <Modal open title={t('songs.preview')} onClose={() => { if (!saving) close() }} contentClassName="max-w-4xl">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {(['poster', 'reading'] as const).map(key => <Button key={key} variant={mode === key ? 'primary' : 'ghost'}
        aria-pressed={mode === key} size="sm" disabled={saving}
        onClick={() => { if (key !== mode) { setImage(undefined); setMode(key); setPage(0) } }}>
        {key === 'poster' ? 'A3' : 'A4'} · {t(`songs.${key}`)}
      </Button>)}
      <span className="ml-auto text-xs tabular-nums text-text-muted">{mode === 'poster' ? '3508 × 4961' : '2480 × 3508'} px</span>
      <Button variant="secondary" size="sm" onClick={() => setZoom(!zoom)} aria-label={t('songs.preview')} aria-pressed={zoom}>
        {zoom ? <ZoomOut size={17}/> : <ZoomIn size={17}/>}
      </Button>
    </div>
    <div key={mode + page} className="grid h-[min(58vh,54rem)] place-items-center overflow-auto rounded-xl bg-bg-secondary p-2">
      {image ? <img src={image.url} alt={t('songs.print')} className={'shadow-lg ' + (zoom ? 'w-full cursor-zoom-out' : 'cursor-zoom-in max-h-[calc(min(58vh,54rem)-1rem)]')}
        onClick={() => setZoom(!zoom)} /> : !failed && <p role="status" className="text-text-muted">{t('songs.rendering')}</p>}
    </div>
    {failed && <p role="alert" className="mt-2 text-sm text-red-500">{t('songs.exportError')}</p>}
    <div className="mt-4 flex items-center gap-2 text-sm text-text-secondary">
      {pages > 1 && <>
        <Button variant="ghost" disabled={!page || saving} size="sm" aria-label={t('common.previous')}
          onClick={() => { setImage(undefined); setPage(page - 1) }}><ChevronLeft size={17}/></Button>
        {page + 1} / {pages}
        <Button variant="ghost" disabled={page === pages - 1 || saving} size="sm" aria-label={t('common.next')}
          onClick={() => { setImage(undefined); setPage(page + 1) }}><ChevronRight size={17}/></Button>
      </>}
      <Button disabled={!image || saving} className="ml-auto" onClick={() => void download()}>
        <Download size={16}/>{t('songs.png')}{pages > 1 && ' · ' + (page + 1) + '/' + pages}
      </Button>
    </div>
  </Modal>
}
