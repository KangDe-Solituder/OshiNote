import { weekLabel } from '../../../features/journal/ticketReport'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Ticket } from 'lucide-react'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { useI18n } from '../../../i18n/useI18n'
import { addDays } from '../../../features/schedule/scheduleModel'
import { loadWeek, prepareBoard } from '../../../features/journal/ticketWeek'
import { createTicket, readTicket, type TicketContent } from '../../../features/journal/tickets'
import { JournalTicket } from '../journal/JournalTicket'

export function TicketWeekDialog({ oshiId, startKey, close }: { oshiId: string; startKey: string; close: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [start, setStart] = useState(startKey)
  const end = addDays(start, 6)
  const [entries, setEntries] = useState<TicketContent[]>([])
  const [excluded, setExcluded] = useState<number[]>([])
  const [status, setStatus] = useState<'busy' | 'ready' | 'error'>('busy')
  useEffect(() => {
    let active = true
    loadWeek(oshiId, start, end).then(rows => {
      if (active) { setEntries(rows); setExcluded([]); setStatus('ready') }
    }).catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [oshiId, start, end])
  const selected = entries.filter((_, i) => !excluded.includes(i))
  const preview = createTicket(selected[0] || { title: t('ticket.name'), date: start })
  const label = start.slice(5).replace('-', '/') + ' – ' + end.slice(5).replace('-', '/')
  function build() {
    const weekly = selected.length >= 2 && selected.length <= 7
    const handoff = prepareBoard(oshiId, weekly ? '今週の推し活' : label + ' ' + t('ticket.board'), weekly ? weekLabel(start, end) : label,
      selected.length ? selected : [{ title: t('ticket.name'), date: start, platform: '', body: '' }])
    navigate('/journal/create?oshiId=' + encodeURIComponent(oshiId), { state: { handoff } })
  }
  return <Modal title={t('ticket.board')} open onClose={close} contentClassName="max-w-xl">
    <div className="flex items-center justify-between text-sm font-semibold text-text-primary">
      <Button variant="ghost" aria-label={t('ticket.previous')} onClick={() => { setStatus('busy'); setStart(addDays(start,-7)) }}><ChevronLeft size={18} /></Button>
      {start} — {end}
      <Button variant="ghost" aria-label={t('ticket.next')} onClick={() => { setStatus('busy'); setStart(addDays(start,7)) }}><ChevronRight size={18} /></Button>
    </div>
    {status !== 'ready' ? <p className="py-6 text-center text-text-secondary">{t(status === 'busy' ? 'common.loading' : 'ticket.failed')}</p> : <>
      <div className="mx-auto my-4 h-[148px] w-[360px] max-w-full overflow-hidden"><JournalTicket item={{ width: 360, height: 148 }} ticket={readTicket(preview.stylePayload)!} /></div>
      <p className="my-3 text-sm text-text-muted">{t(entries.length ? 'ticket.pick' : 'ticket.empty')}</p>
      <div className="max-h-[29vh] overflow-y-auto">{entries.map((entry,i) =>
        <label key={i} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm text-text-primary hover:bg-bg-secondary">
          <input type="checkbox" className="accent-accent" checked={!excluded.includes(i)} onChange={() => setExcluded(old => old.includes(i) ? old.filter(n => n !== i) : [...old,i])} />
          <span className="shrink-0 text-xs tabular-nums text-text-muted">{entry.date.slice(5)}</span>
          <span className="min-w-0 flex-1 truncate">{entry.title || t('common.untitled')}</span>
          <span className="max-w-[24%] truncate text-xs text-accent">{entry.platform}</span>
        </label>)}</div>
      {selected.length > 8 && <p className="mt-2 text-xs text-text-muted">{t('ticket.extra')}</p>}
      <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={close}>{t('common.cancel')}</Button>
        <Button onClick={build}><Ticket size={16} />{selected.length ? t('ticket.build', { count: selected.length }) : t('ticket.blank')}</Button>
      </div>
    </>}
  </Modal>
}
