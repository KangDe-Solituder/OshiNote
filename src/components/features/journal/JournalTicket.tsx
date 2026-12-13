import { useLayoutEffect, useRef } from 'react'
import { MonitorPlay, Tv } from 'lucide-react'
import { parseStylePayload } from '../../../features/journal/journalItemStyles'
import type { JournalDraftItem } from '../../../types'
import { readTicket, ticketInks, type TicketStyle } from '../../../features/journal/tickets'
import { MediaImage } from '../../ui/MediaImage'
import { JournalStickerArt } from './JournalStickerArt'

type Ticket = NonNullable<ReturnType<typeof readTicket>>

export function TicketDecal({ style, size }: { style: TicketStyle; size: number }) {
  return <div className="grid place-items-center rounded-full" style={{ width: size, height: size, backgroundColor: style.stickerBackground }}>
    <TicketArtwork style={style} size={style.stickerBackground ? size * .84 : size} />
  </div>
}

function TicketArtwork({ style, size }: { style: TicketStyle; size: number }) {
  const asset = style.stickerAsset
  if (asset?.imagePath) return <div style={{ width: size, height: size }}>
    <MediaImage path={asset.imagePath} alt="" eager reserveHeight={false} className="h-full w-full !bg-transparent" imgStyle={{ objectFit: 'contain' }} />
  </div>
  return <JournalStickerArt icon={asset?.icon || style.sticker} size={size}
    color={asset?.color || ticketInks[style.tone].accent} outline={asset?.outline ?? true} />
}

export function JournalTicket({ item, ticket }: { item: Pick<JournalDraftItem, 'width' | 'height' | 'stylePayload'>; ticket: Ticket }) {
  const { width: w, height: h } = item
  const { title, body, style } = ticket
  const { paper, ink, accent, stub } = ticketInks[style.tone]
  const report = !!parseStylePayload(item.stylePayload).weeklyPass && !style.setlist
  const wide = report && w / h > 2.65
  const unit = report ? Math.min(w / 420, h / 252) * (wide ? 1.28 : 1) : Math.min(w / 420, h / 166)
  const size = 14 * unit * style.scale
  const split = Math.round(w * (report ? .81 : .795))
  const cut = 8 * unit
  const pad = (report ? 18 : 17) * unit
  const bars = [2,1,1,3,1,1,2,1,2,3,1,1,1,2,1,3,1,1,2,1,1,2,2,1,1,3,1,1,2,2,1,1,1,3,2,1]
  const tracks = style.setlist && body ? body.split('\n') : []
  const columns = tracks.length > 9 && !style.image ? 2 : 1
  const trackSize = Math.min(size * .72, Math.max(9, (h - 83 * unit - 2.9 * size) / (Math.ceil(tracks.length / columns) * 1.48)))
  const lines = Math.max(1, Math.floor((h - 70 * unit - size * 2.85) / (size * 1.5)))
  return (
    <div className="pointer-events-none relative h-full w-full" style={{ color: ink, textAlign: 'left', fontSize: (report ? 13.4 : 12) * unit, lineHeight: 1.3, filter: 'drop-shadow(0 3px 4px #44273d23)' }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} className="absolute inset-0">
        <path fill={paper} d={`M8 0 H${split-cut} a${cut} ${cut} 0 0 0 ${cut} ${cut} V${h-cut} a${cut} ${cut} 0 0 0 -${cut} ${cut} H8 Q0 ${h} 0 ${h-8} V8 Q0 0 8 0Z`} />
        <path fill={stub} d={`M${split} ${cut} a${cut} ${cut} 0 0 0 ${cut} -${cut} H${w-8} Q${w} 0 ${w} 8 V${h-8} Q${w} ${h} ${w-8} ${h} H${split+cut} a${cut} ${cut} 0 0 0 -${cut} -${cut}Z`} />
        <path d={`M${split} ${cut} V${h-cut}`} stroke={ink} opacity=".5" strokeDasharray={`${3*unit} ${3*unit}`} />
        <rect x={6*unit} y={6*unit} width={split-16*unit} height={h-12*unit} rx={5*unit} fill="none" stroke={accent} opacity=".48" />
        {[1, .78, .56].map(r => <circle key={r} cx={split - h*.46} cy={h*.51} r={h*.39*r} stroke={accent} strokeWidth={unit*3} opacity=".08" fill="none" />)}
      </svg>
      <div className="absolute flex flex-col overflow-hidden" style={{ inset: pad, right: w - split + pad + 3 }}>
        <div className="flex shrink-0 items-center justify-between gap-2 font-bold" style={{ color: accent, letterSpacing: '.07em' }}>
          <span className="flex min-w-0 items-center gap-[.45em]">
            {report && (/youtube/i.test(style.platform) ? <MonitorPlay size="1.15em" /> : <Tv size="1.15em" />)}
            <span className="truncate">{style.platform || 'LIVE'}</span>
          </span>
          <span className="shrink-0 truncate font-mono" style={{ maxWidth: '60%' }}>{report ? passDate(style.date) : style.date}</span>
        </div>
        <div className="mt-[0.65em] flex min-h-0 flex-1 gap-[1em]">
          {style.image && <MediaImage path={style.image} alt="" eager reserveHeight={false} className="h-full w-[30%] shrink-0 overflow-hidden rounded-md" imgStyle={{ objectFit: 'cover' }} />}
          {report ? <ReportText size={size} title={title} body={body} /> :
          <div className="min-w-0 flex-1 overflow-hidden" style={{ overflowWrap: 'anywhere' }}>
            <div className="line-clamp-2 font-bold" style={{ fontSize: size * 1.24, lineHeight: 1.2 }}>{title}</div>
            {tracks.length > 0 ? <div className="mt-[.65em]" style={{ fontSize: trackSize, lineHeight: 1.48, columnCount: columns }}>
              {tracks.map((track, i) => <div key={i} className="truncate">{track}</div>)}
            </div> : <div className="mt-[.42em] whitespace-pre-wrap" style={{ fontSize: size, lineHeight: 1.5, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }}>{body}</div>}
          </div>}
        </div>
        <div className="mt-[.45em] flex items-center gap-[.7em] text-[.73em] font-bold tracking-[.19em]" style={{ color: accent }}>OSHI NOTE <span className="h-px flex-1 bg-current opacity-40" /> LIVE PASS</div>
      </div>
      <div className="absolute inset-y-0 right-0 flex flex-col items-center justify-between overflow-hidden" style={{ left: split, paddingBlock: pad }}>
        <strong className="max-w-full truncate font-mono">№ {style.serial}</strong>
        {style.sticker !== 'none' && <div style={{ transform: 'rotate(9deg)' }}><TicketDecal style={style} size={Math.min((report ? 70 : 47)*unit, (w-split)*.82, h*.5)} /></div>}
        <svg width="70%" height={24*unit} viewBox="0 0 72 24" preserveAspectRatio="none" fill={ink}>
          {bars.map((bar,i) => <rect key={i} x={i*2} width={bar*.78} height={i%4 ? 21 : 24} />)}
        </svg>
      </div>
    </div>
  )
}

function passDate(value: string) {
  const match = /^(\d{4})-(\d\d)-(\d\d)(?:[ T]\d\d:\d\d)?$/.exec(value)
  if (!match) return value
  const day = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).getUTCDay()
  return match[2] + '.' + match[3] + ' ' + ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][day]
}

// Fit the reflection after wrapping the title, leaving the barcode and footer in place.
function ReportText({ title, body, size }: { title: string; body: string; size: number }) {
  const text = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = text.current
    if (!node) return
    const fit = () => {
      node.style.webkitLineClamp = "unset"
      let px = size
      node.style.fontSize = px + 'px'
      while (node.scrollHeight > node.clientHeight && px > size * .66) {
        px -= .25
        node.style.fontSize = px + 'px'
      }
      node.style.webkitLineClamp = String(Math.max(1, Math.floor(node.clientHeight / (px * 1.47))))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    fit()
    return () => observer.disconnect()
  }, [size, body, title])
  return <div className="flex min-w-0 flex-1 flex-col overflow-hidden" style={{ overflowWrap: 'anywhere', lineBreak: 'strict' }}>
    <div className="line-clamp-2 shrink-0 font-extrabold" style={{ fontSize: size * 1.19, lineHeight: 1.33, letterSpacing: '-.015em' }}>{title}</div>
    <div ref={text} className="min-h-0 flex-1 overflow-hidden whitespace-pre-line" style={{ marginTop: size * .4, display: '-webkit-box', WebkitBoxOrient: 'vertical', lineHeight: 1.47 }}>{body}</div>
  </div>
}
