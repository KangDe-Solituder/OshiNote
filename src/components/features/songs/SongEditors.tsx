import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import { useI18n } from '../../../i18n/useI18n'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { formatTime, normalize, parseTime, songKey, validUrl, type Songbook, type Show, type Song } from '../../../features/songs/songbook'

interface EditorProps {
  book: Songbook
  onSave: (book: Songbook) => Promise<boolean>
  onClose: () => void
}

function EditorActions({ disabled, remove, used }: { disabled: boolean; remove?: () => void; used?: boolean }) {
  const { t } = useI18n()
  return <>
    {used && <p className="text-xs text-text-muted">{t('songs.used')}</p>}
    <div className="flex items-center justify-between gap-2">
      {remove && <Button type="button" variant="ghost" className="text-red-500" disabled={used} onClick={() => { if (window.confirm(t('songs.clear'))) remove() }}><Trash2 size={15}/>{t('common.delete')}</Button>}
      <Button className="ml-auto" type="submit" disabled={disabled}>{t('common.save')}</Button>
    </div>
  </>
}

export function SongEditor({ book, song, onClose, onSave }: EditorProps & { song: Song }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(song)
  const existing = book.songs.some(s => s.id === song.id)
  const duplicate = book.songs.some(s => s.id !== song.id && songKey(s) === songKey(draft))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function save(songs: Song[]) {
    setBusy(true)
    if (await onSave({ ...book, songs })) onClose()
    else { setError(true); setBusy(false) }
  }
  return <Modal open title={t(existing ? 'songs.editSong' : 'songs.addSong')} onClose={busy ? () => {} : onClose}>
    <form onSubmit={e => {
      e.preventDefault()
      if (duplicate || !draft.title.trim() || busy) return
      const entry = { ...draft, title: draft.title.trim(), artist: draft.artist.trim() }
      void save(existing ? book.songs.map(s => s.id === song.id ? entry : s) : [...book.songs, entry])
    }}>
      <fieldset disabled={busy} className="song-fields">
        <label>{t('songs.song')} *<input required autoFocus value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
        <label>{t('songs.artist')}<input value={draft.artist} onChange={e => setDraft({ ...draft, artist: e.target.value })}/></label>
        <label className="flex gap-2"><input type="checkbox" checked={draft.review} onChange={e => setDraft({ ...draft, review: e.target.checked })}/>{t('songs.review')}</label>
        {(duplicate || error) && <p role="alert" className="text-red-500">{t(duplicate ? 'songs.duplicate' : 'songs.error')}</p>}
        <EditorActions disabled={duplicate || !draft.title.trim()} used={book.shows.some(s => s.tracks.some(p => p.songId === song.id))}
          remove={existing ? () => void save(book.songs.filter(s => s.id !== song.id)) : undefined}/>
      </fieldset>
    </form>
  </Modal>
}

export function ShowEditor({ book, show, onClose, onSave }: EditorProps & { show: Show }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(show)
  const [newSong, setNewSong] = useState<Song>()
  const [pending, setPending] = useState<Song[]>([])
  const [tracks, setTracks] = useState(() => show.tracks.map(p => ({ songId: p.songId, time: formatTime(p.seconds) })))
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const existing = book.shows.some(s => s.id === show.id)
  const invalid = (!!draft.url.trim() && !validUrl(draft.url.trim())) || tracks.some(p => Number.isNaN(parseTime(p.time)))
  const options = [...book.songs, ...pending]
  const songs = new Map(options.map(s => [s.id, s]))
  function appendTrack(songId: string) {
    setTracks(rows => [...rows, { songId, time: '' }])
    setQuery('')
  }
  function move(i: number, offset: number) {
    const next = [...tracks]
    next.splice(i + offset, 0, ...next.splice(i, 1))
    setTracks(next)
  }
  async function save(shows: Show[]) {
    setBusy(true)
    // Only commit new songs still present in the final setlist, together with the show.
    const kept = shows.find(s => s.id === show.id)
    const additions = pending.filter(s => kept?.tracks.some(track => track.songId === s.id))
    if (await onSave({ ...book, songs: [...book.songs, ...additions], shows })) onClose()
    else { setError(true); setBusy(false) }
  }
  return <><Modal open title={t(existing ? 'songs.editShow' : 'songs.addShow')} contentClassName="max-w-2xl" onClose={busy ? () => {} : onClose}>
    <form onSubmit={e => {
      e.preventDefault()
      if (!draft.title.trim() || busy || invalid) return
      const entry = { ...draft, title: draft.title.trim(), url: draft.url.trim(),
        ...(draft.url.trim() !== show.url ? { source: '', comment: '' } : {}),
        tracks: tracks.map(p => ({ songId: p.songId, seconds: parseTime(p.time) })) }
      void save(existing ? book.shows.map(s => s.id === show.id ? entry : s) : [entry, ...book.shows])
    }}>
      <fieldset disabled={busy} className="song-fields">
        <p className="text-xs text-text-muted">{t('songs.optional')}</p>
        <label>{t('songs.show')} *<input required value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
        <div className="flex flex-wrap gap-3">
          <label className="min-w-0 flex-[2_1_14rem]">{t('songs.url')}<input type="url" placeholder="https://" value={draft.url} onChange={e => setDraft({ ...draft, url: e.target.value })}/></label>
          <label className="flex-1">{t('songs.date')}<input type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })}/></label>
        </div>
        <label>{t('songs.memo')}<textarea rows={2} value={draft.memo} onChange={e => setDraft({ ...draft, memo: e.target.value })}/></label>
        <h3 className="font-semibold">{t('songs.list')} · {tracks.length}</h3>
        <div className="max-h-[28vh] overflow-y-auto">
          {tracks.map((p,i) => <div key={i} className="flex items-center gap-2 border-b border-border-color py-1.5">
            <span className="w-5 text-xs text-text-muted">{i+1}</span>
            <span className="min-w-0 flex-1 truncate">{songs.get(p.songId)?.title} <small className="text-text-muted">{songs.get(p.songId)?.artist}</small></span>
            <span className="w-[7.5em]"><input aria-label={t('songs.time') + (i+1)} placeholder="hh:mm:ss" value={p.time} onChange={e => setTracks(tracks.map((v,j) => j === i ? { ...v, time: e.target.value } : v))}/></span>
            <button type="button" disabled={!i} title={t('songs.moveUp')} onClick={() => move(i,-1)}><ArrowUp size={16}/></button>
            <button type="button" disabled={i === tracks.length-1} title={t('songs.moveDown')} onClick={() => move(i,1)}><ArrowDown size={16}/></button>
            <button type="button" title={t('common.delete')} onClick={() => setTracks(tracks.filter((_,j) => j !== i))}><X size={16}/></button>
          </div>)}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <input placeholder={t('songs.select')} aria-label={t('songs.select')} value={query}
              onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
              onChange={e => setQuery(e.target.value)} />
            <Button type="button" size="sm" variant="secondary" className="shrink-0"
              onClick={() => setNewSong({ id: crypto.randomUUID(), title: query.trim(), artist: '', review: false })}>
              <Plus size={14}/>{t('songs.addSong')}
            </Button>
          </div>
          <div className="max-h-32 overflow-y-auto">
            {options.filter(s => normalize(s.title+' '+s.artist).includes(normalize(query))).map(s =>
              <button key={s.id} type="button" className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-bg-secondary" onClick={() => appendTrack(s.id)}>
                <Plus size={14}/>{s.title} <small className="text-text-muted">{s.artist}</small>
              </button>)}
          </div>
        </div>
        {(invalid || error) && <p role="alert" className="text-red-500">{t(invalid ? 'songs.invalid' : 'songs.error')}</p>}
        <EditorActions disabled={invalid || !draft.title.trim()} remove={existing ? () => void save(book.shows.filter(s => s.id !== show.id)) : undefined} />
      </fieldset>
    </form>
  </Modal>
    {newSong && <SongEditor book={{ ...book, songs: options }} song={newSong}
      onClose={() => setNewSong(undefined)}
      onSave={async next => {
        const song = next.songs.find(s => s.id === newSong.id)
        if (!song) return false
        setPending(rows => [...rows, song])
        appendTrack(song.id)
        return true
      }}/>}
  </>
}
