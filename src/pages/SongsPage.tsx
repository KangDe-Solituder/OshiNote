import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { ChevronDown, Disc3, Download, ExternalLink, FileText, Import, Mic2, Music2, Pencil, Play, Plus, Search, Ticket } from 'lucide-react'
import { PAGE_CONTENT_CLASS, PAGE_DASHBOARD_FRAME_CLASS, PAGE_HEADER_CLASS } from '../components/layout/pageShell'
import { useRoutePending } from '../components/layout/routeReveal'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { SongPosterDialog } from '../components/features/songs/SongPosterDialog'
import { SongEditor, ShowEditor } from '../components/features/songs/SongEditors'
import { useI18n } from '../i18n/useI18n'
import { useOshiStore } from '../stores/oshiStore'
import { loadSongbook, saveSongbook } from '../features/songs/songbookService'
import {
  bookCsv, byArtist, emptyBook, formatTime, mergeBooks, normalize, parseBook, playbackUrl,
  type Show, type Song, type Songbook,
} from '../features/songs/songbook'
import { prepareBoard } from '../features/journal/ticketWeek'
import './songs.css'

// Optional private archive in this local build. Public builds only include the file importer.
const seeds = import.meta.glob<string>('../features/songs/*.local', { query: '?raw', import: 'default' })
const minase = Object.entries(seeds).find(([key]) => key.endsWith('/minase.local'))?.[1]

type Dialog = { kind: 'song'; song: Song } | { kind: 'show'; show: Show } | { kind: 'export' } | { kind: 'preview' } | { kind: 'import'; book: Songbook }
type ExportType = 'json' | 'csv'

async function openLink(url: string) {
  if (!url) return
  if (isTauri()) await invoke('open_external_url', { url })
  else window.open(url, '_blank', 'noopener,noreferrer')
}

async function writeExport(name: string, book: Songbook, ext: ExportType) {
  const content = ext === 'csv' ? bookCsv(book) : JSON.stringify(book, null, 2)
  const fileName = name.replace(/[<>:"/\\|?*]/g, '_') + '.oshisongs.' + ext
  if (isTauri()) {
    const file = await save({ defaultPath: fileName, filters: [{ name: 'OshiNote', extensions: [ext] }] })
    if (file) await writeTextFile(file, content)
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}

export default function SongsPage() {
  const { oshiId } = useParams()
  return oshiId ? <Library key={oshiId} oshiId={oshiId} /> : null
}

function Library({ oshiId }: { oshiId: string }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const name = useOshiStore(s => s.oshis.find(o => o.id === oshiId)?.name) || ''
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof loadSongbook>>>()
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog>()
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'songs' | 'shows'>('songs')
  const [opened, setOpened] = useState<string | null>(null)
  const [detail, setDetail] = useState<string>()
  const file = useRef<HTMLInputElement>(null)
  const main = useRef<HTMLElement>(null)
  useRoutePending(!loaded && !error)
  useEffect(() => {
    let active = true
    loadSongbook(oshiId).then(value => { if (active) setLoaded(value) }).catch(() => { if (active) setError(t('songs.loadError')) })
    return () => { active = false }
  }, [oshiId, t])
  const book = loaded?.book || emptyBook
  const q = normalize(query)
  const { songs, performances, shows, groups, total } = useMemo(() => {
    const songs = new Map(book.songs.map(s => [s.id, s]))
    const performances = new Map<string, { show: Show; seconds: number | null }[]>()
    let total = 0
    for (const show of book.shows) for (const track of show.tracks) {
      if (!performances.has(track.songId)) performances.set(track.songId, [])
      performances.get(track.songId)!.push({ show, seconds: track.seconds })
      total++
    }
    const matching = new Set(book.songs.filter(s => normalize(s.title+' '+s.artist).includes(q)).map(s => s.id))
    const shows = book.shows.filter(s => {
      if (normalize(s.title+' '+s.date).includes(q)) return true
      return s.tracks.some(row => matching.has(row.songId))
    })
    const groups = byArtist(book.songs.filter(s => matching.has(s.id) || performances.get(s.id)?.some(p => normalize(p.show.title+' '+p.show.date).includes(q))))
    return { songs, performances, shows, groups, total }
  }, [book, q])

  async function commit(next: Songbook) {
    if (!loaded || busy) return false
    setBusy(true)
    try {
      setLoaded(await saveSongbook(oshiId, next, loaded.revision))
      setError('')
      return true
    } catch { return false }
    finally { setBusy(false) }
  }
  function close() { setDialog(undefined) }
  async function preview(input: Promise<string>) {
    setError('')
    try { setDialog({ kind: 'import', book: mergeBooks(book, parseBook(await input)) }) }
    catch { setError(t('songs.loadError')) }
  }
  const selected = detail ? songs.get(detail) : undefined
  const empty = !book.songs.length && !book.shows.length
  const seed = /[涼凉]花みなせ|suzuka\s*minase/i.test(name) && !book.shows.some(s => s.id === 'JQy8lMrRr7k')
  const add = () => tab === 'songs'
    ? setDialog({ kind: 'song', song: { id: crypto.randomUUID(), title: '', artist: '', review: false } })
    : setDialog({ kind: 'show', show: { id: crypto.randomUUID(), title: '', date: '', url: '', memo: '', source: '', comment: '', tracks: [] } })
  function makeTicket(show: Show) {
    const body = show.tracks.map((p,i) => String(i+1).padStart(2,'0') + '  ' + songs.get(p.songId)!.title).join('\n')
    const handoff = prepareBoard(oshiId, show.title, show.date, [{ title: show.title, date: show.date, platform: name + '  /  SETLIST', body, setlist: true }])
    navigate('/journal/create?oshiId=' + encodeURIComponent(oshiId), { state: { handoff } })
  }
  const seedButton = minase && seed && <Button onClick={() => void preview(minase())}><Disc3 size={18}/>{t('songs.seed')}</Button>
  const incoming = dialog?.kind === 'import' ? dialog.book : null
  const unchanged = incoming && incoming.shows.length === book.shows.length && incoming.songs.length === book.songs.length
  if (!loaded) return <div className="p-8 text-text-secondary">{error || t('common.loading')}</div>
  return <div className="flex h-full min-h-0 flex-col bg-bg-primary text-text-primary">
    <header className={PAGE_HEADER_CLASS}>
      <div className={PAGE_DASHBOARD_FRAME_CLASS + ' flex flex-wrap items-center gap-3'}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft/25 text-accent"><Mic2 size={24}/></span>
        <div className="mr-auto">
          <h1 className="text-2xl font-bold">{t('nav.songs')}</h1>
          <p className="text-sm text-text-secondary">{t('songs.stats', { songs: book.songs.length, shows: book.shows.length, tracks: total })}</p>
        </div>
        <input ref={file} hidden type="file" accept=".json" onChange={e => { const f = e.target.files?.[0]; if (f) void preview(f.text()); e.target.value = '' }} />
        <Button variant="ghost" onClick={() => file.current?.click()} title={t('songs.json')}><Import size={16}/>{t('songs.import')}</Button>
        <Button variant="secondary" disabled={empty} onClick={() => setDialog({kind:'export'})}><Download size={16}/>{t('songs.export')}</Button>
        <Button onClick={add}><Plus size={16}/>{t(tab === 'songs' ? 'songs.addSong' : 'songs.addShow')}</Button>
      </div>
    </header>
    <div className="px-[var(--page-gutter)]">
      <div className={PAGE_DASHBOARD_FRAME_CLASS + ' flex flex-wrap items-center gap-2 pt-5'}>
        {(['songs','shows'] as const).map(key => <button key={key} aria-pressed={tab === key} onClick={() => { setTab(key); main.current?.scrollTo(0,0) }}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-text-secondary transition-colors hover:bg-bg-secondary aria-pressed:bg-accent/10 aria-pressed:text-accent">
          {key === 'songs' ? <Music2 size={16}/> : <Mic2 size={16}/>}{t(`songs.${key}`)}
        </button>)}
        <label className="ml-auto flex w-[min(100%,25rem)] items-center gap-2 rounded-xl border border-border-color bg-bg-card px-3 py-2.5 text-sm text-text-muted focus-within:border-accent">
          <Search size={17}/><input className="min-w-0 flex-1 bg-transparent text-text-primary outline-none" type="search" placeholder={t('songs.search')} value={query} onChange={e => { setQuery(e.target.value); main.current?.scrollTo(0,0) }}/>
        </label>
        {!empty && seedButton}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
    <main className={PAGE_CONTENT_CLASS} ref={main}>
      <div key={tab} className={PAGE_DASHBOARD_FRAME_CLASS + ' song-view'}>
        {empty ? <div className="grid justify-items-center gap-5 py-[12vh] text-text-muted">
          <Disc3 size={72} strokeWidth={1.1} className="text-accent"/><p>{t('songs.empty')}</p>{seedButton}
        </div> : tab === 'songs' ? <div className="song-library">
          {groups.map(([artist, list]) => <section key={artist} className="mb-4 break-inside-avoid rounded-2xl border border-border-color bg-bg-card p-3 shadow-e1">
            <h2 className="mb-1 flex items-center gap-2 border-b border-border-color px-2 pb-3 pt-1 font-bold">
              <Disc3 size={18} className="shrink-0 text-accent"/><span className="min-w-0 flex-1 break-words">{artist || '—'}</span>
              <span className="text-xs font-medium text-text-muted">{list.length}</span>
            </h2>
            {list.map(song => <button key={song.id} onClick={() => setDetail(song.id)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-accent/10 hover:text-accent">
              <span className="min-w-0 flex-1 break-words">{song.title}</span>
              {song.review && <span className="text-xs text-accent">{t('songs.review')}</span>}
              <span className="text-xs tabular-nums text-text-muted">{performances.get(song.id)?.length || '–'}</span>
            </button>)}
          </section>)}
        </div> : <div className="song-shows">
          {shows.map(show => {
            const index = book.shows.indexOf(show)
            const expanded = opened === show.id || (opened === null && show === shows[0])
            return <section key={show.id} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border-color bg-bg-card shadow-e1">
              <button onClick={() => setOpened(expanded ? '' : show.id)} aria-expanded={expanded} className="flex w-full items-center gap-4 p-4 text-left hover:bg-accent/5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-4 border-double border-accent/30 bg-accent/10 font-mono font-bold text-accent">{String(index+1).padStart(2,'0')}</span>
                <span className="min-w-0 flex-1"><strong className="block break-words">{show.title}</strong>
                  <span className="text-xs text-text-muted">{[show.date, t('songs.list')+' · '+show.tracks.length, show.source].filter(Boolean).join('　')}</span>
                </span>
                <ChevronDown className={'shrink-0 text-text-muted transition-transform ' + (expanded ? 'rotate-180' : '')} size={18}/>
              </button>
              {expanded && <div className="song-view px-4 pb-4">
                <div className="mb-2 flex flex-wrap gap-1">
                  {show.url && <Button variant="ghost" size="sm" onClick={() => void openLink(playbackUrl(show))}><ExternalLink size={14}/>{t('songs.open')}</Button>}
                  {show.comment && <Button variant="ghost" size="sm" onClick={() => void openLink(playbackUrl(show,null,true))}>{t('songs.source')}</Button>}
                  <Button variant="ghost" size="sm" onClick={() => setDialog({kind:'show', show})}><Pencil size={14}/>{t('common.edit')}</Button>
                  <Button size="sm" variant="secondary" className="ml-auto" onClick={() => makeTicket(show)}><Ticket size={15}/>{t('songs.makeTicket')}</Button>
                </div>
                {show.memo && <p className="mb-2 whitespace-pre-wrap break-words px-2 text-xs text-text-muted">{show.memo}</p>}
                {!show.tracks.length && <p className="p-3 text-sm text-text-muted">{t('songs.noSongs')}</p>}
                {show.tracks.map((p,i) => {
                  const song = songs.get(p.songId)!
                  return <div key={i} className="flex items-center gap-3 border-t border-border-color px-1 py-2 text-sm">
                    <span className="w-5 shrink-0 text-center text-xs text-text-muted">{i+1}</span>
                    <button onClick={() => setDetail(song.id)} className="min-w-0 flex-1 break-words text-left hover:text-accent">
                      {song.title} <span className="ml-1 text-xs text-text-muted">{song.artist || (song.review && t('songs.review'))}</span>
                    </button>
                    <button disabled={!show.url} onClick={() => void openLink(playbackUrl(show,p.seconds))} className="flex items-center gap-1 font-mono text-xs text-accent disabled:text-text-muted">
                      {show.url && <Play size={12}/>}{formatTime(p.seconds) || '—'}
                    </button>
                  </div>
                })}
              </div>}
            </section>
          })}
        </div>}
        {!empty && !(tab === 'songs' ? groups : shows).length && <p className="p-8 text-center text-text-muted">{t('songs.none')}</p>}
      </div>
    </main>
    {selected && <Modal open title={selected.title} onClose={() => setDetail(undefined)}>
      <div className="mb-4 flex items-center justify-between gap-2 text-sm text-text-secondary">
        <span>{selected.artist || '—'} {selected.review && t('songs.review')}</span>
        <Button variant="secondary" onClick={() => { setDetail(undefined); setDialog({ kind:'song',song:selected }) }}><Pencil size={14}/>{t('common.edit')}</Button>
      </div>
      {(performances.get(selected.id) || []).map(({show, seconds},i) =>
        <div key={i} className="flex items-center gap-2 border-t border-border-color py-3 text-sm text-text-primary">
          <button className="min-w-0 flex-1 break-words text-left hover:text-accent" onClick={() => {
            setDetail(undefined); setTab('shows'); setOpened(show.id); setQuery(show.title)
            main.current?.scrollTo(0,0)
          }}>{show.title}</button>
          <button className="flex items-center gap-1 font-mono text-xs text-accent disabled:text-text-muted" disabled={!show.url} onClick={() => void openLink(playbackUrl(show, seconds))}>
            {show.url && <Play size={14}/>}{formatTime(seconds) || '—'}
          </button>
        </div>)}
      {!performances.has(selected.id) && <p className="text-sm text-text-muted">{t('songs.noShow')}</p>}
    </Modal>}
    {dialog?.kind === 'song' && <SongEditor song={dialog.song} book={book} onSave={commit} onClose={close}/>}
    {dialog?.kind === 'show' && <ShowEditor show={dialog.show} book={book} onSave={commit} onClose={close}/>}
    {incoming && <Modal open onClose={() => { if (!busy) close() }} title={t('songs.to', { name })}>
      <p className="text-sm text-text-secondary">{t(unchanged ? 'songs.same' : 'songs.merge')}</p>
      <p className="my-4 font-medium text-accent">{t('songs.stats', { songs: incoming.songs.length-book.songs.length, shows: incoming.shows.length-book.shows.length, tracks: incoming.shows.reduce((n,s) => n+s.tracks.length,0)-total })}</p>
      {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
      <div className="flex justify-end gap-2"><Button disabled={busy} variant="ghost" onClick={close}>{t('common.cancel')}</Button>
        <Button disabled={busy || !!unchanged} onClick={async () => { if (await commit(incoming)) { setQuery(''); close() } else setError(t('songs.error')) }}>{t('songs.import')}</Button>
      </div>
    </Modal>}
    {dialog?.kind === 'preview' && <SongPosterDialog name={name} songs={book.songs} close={close}/>}
    {dialog?.kind === 'export' && <Modal open onClose={close} title={t('songs.export')}>
      <div className="grid gap-2">{(['json','csv','png'] as const).map(ext => <Button key={ext} variant="secondary" className="justify-start" disabled={ext === 'png' && !book.songs.length} onClick={async () => {
        if (ext === 'png') { setDialog({ kind: 'preview' }); return }
        close()
        try { await writeExport(name,book,ext); setError('') } catch { setError(t('songs.exportError')) }
      }}><FileText size={16}/>{t(ext === 'csv' ? 'songs.csv' : ext === 'json' ? 'songs.json' : 'songs.print')}</Button>)}</div>
    </Modal>}
  </div>
}
