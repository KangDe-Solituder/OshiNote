import { useContext } from 'react'
import { ImagePlus } from 'lucide-react'
import type { JournalDraftItem } from '../../../types'
import { defaultClosing, defaultThanks, type readBlock } from '../../../features/journal/ticketReport'
import { readTicket } from '../../../features/journal/tickets'
import blossom from '../../../features/journal/report-sakura.png'
import { MediaImage } from '../../ui/MediaImage'
import { TicketDecal } from './JournalTicket'
import { ReportItems } from './ReportItems'
import './ticketReport.css'

type Block = NonNullable<ReturnType<typeof readBlock>>

export function WeeklyBlock({ item, block }: { item: JournalDraftItem; block: Block }) {
  const tickets = useContext(ReportItems).flatMap(row => {
    const ticket = !row.staged && readTicket(row.stylePayload)
    return ticket ? [ticket.style] : []
  })
  const heading = block.kind === 'heading'
  const ratio = item.width / item.height
  const feature = heading && ratio > 9
  const strip = heading && !feature && ratio > 3.3 && tickets.some(style => style.sticker !== 'none')
  const count = tickets.length
  const large = count === 2 || (!heading && count === 3)
  const width = feature ? 1864 : strip ? count === 6 ? 1230 : 1800 : large ? 810 : 600
  const height = feature ? 115 : large ? 425 : heading ? 265 : 290
  const scale = Math.min(item.width * .99 / width, item.height * .98 / height)
  const title = block.title ?? (block.autoTitle || '今週の推し活')
  const date = block.date ?? block.autoDate ?? ''
  const name = block.name ?? block.autoName ?? ''
  const dates = date.split(/\s*[–—〜~]\s*|\s+-\s+/)
  const badges = tickets.filter(style => style.sticker !== 'none').slice(0, count === 6 ? 5 : 7)
  const text = Array.from(title)
  return <div className={feature ? 'weekly-art feature' : 'weekly-art'} data-n={count}
    style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})` }}>
    {heading ? <div className="head" style={{ width: '100%' }}>
      <div className="titling">
        <div className="kicker">WEEKLY LOG</div>
        <div className="weekly-title" style={{ fontSize: Math.min(feature ? 60 : 78, (feature ? 450 : 514) / Math.max(1, text.length)) }}>
          {text.slice(0, -3).join('')}<em>{text.slice(-3).join('')}</em>
        </div>
        {date && <div className="dates" style={{ fontSize: Math.min(feature ? 36 : 32, 700 / date.length) }}>
          {dates.length === 2 ? <>{dates[0]}<i />{dates[1]}</> : date}
        </div>}
        <div className="signature" style={{ fontSize: Math.min(feature ? 28 : 25, 290 / Math.max(1, name.length)) }}>
          {name}{!!count && <strong>{String(count).padStart(2, '0')} LIVE {count === 1 ? 'PASS' : 'PASSES'}</strong>}
        </div>
        <img className="flower" src={blossom} alt="" draggable={false} />
        <span className="star">✦</span>
      </div>
      {strip && <div className="strip">{badges.map((style, i) =>
        <span key={i}><TicketDecal style={style} size={count === 6 ? 98 : 130} /></span>)}</div>}
    </div> : <Message block={block} />}
  </div>
}

function Message({ block }: { block: Block }) {
  const thanks = (block.thanks ?? defaultThanks).split('\n')
  const closing = block.closing ?? defaultClosing
  const length = (s: string) => Math.max(1, ...s.split('\n').map(line => Array.from(line).length))
  const lines = thanks.length + closing.split('\n').length
  const size = (s: string, max: number) => Math.min(max, 252 / length(s), 126 / lines)
  return <div className="ending">
    <div className="photo">
      <div className="portrait">
        {block.photo ? <MediaImage path={block.photo} alt="" eager reserveHeight={false} imgStyle={{ objectFit: 'cover' }} className="h-full w-full" /> : <ImagePlus size={64} strokeWidth={1.3} />}
      </div>
    </div>
    <div className="word">
      {thanks.map((line, i) => <b key={i} style={{ fontSize: size(line, i ? 34 : 28), color: i ? '#b95576' : '#9e536b' }}>{line || ' '}</b>)}
      {closing && thanks.join('') && <hr />}
      <small style={{ fontSize: size(closing, 25) }}>{closing}</small>
      <svg viewBox="0 0 142 30"><path d="M1 21 Q39 3 106 12 Q114 13 67 22 M119 13 Q106 -2 119 -1 Q124 -1 127 5 C140 -8 149 4 125 20Z" stroke="#df8aab" fill="none" strokeWidth="3.5" strokeLinecap="round" /></svg>
    </div>
  </div>
}
