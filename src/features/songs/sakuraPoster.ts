import regular from './sakura/zen-maru-500.woff2?url'
import bold from './sakura/zen-maru-700.woff2?url'
import black from './sakura/zen-maru-900.woff2?url'
import blossoms from './sakura/blossoms.svg?url'
import { orderedSongs, sheetLayout, songLines, type SheetMode } from './posterLayout'
import type { Song } from './songbook'

const orders = import.meta.glob<string>('./sakura/*.local', { query: '?raw', import: 'default', eager: true })
const order = orders['./sakura/artist-order.local']?.trim().split(/\r?\n/) || []
const family = '"OshiSakura", "Yu Gothic", Meiryo, "Microsoft YaHei", sans-serif'
type Brush = CanvasRenderingContext2D

let art: Promise<HTMLImageElement> | undefined
async function loadArtwork() {
  const image = new Image()
  image.src = blossoms
  const fonts = [regular, bold, black].map((url, i) => new FontFace('OshiSakura', 'url("' + url + '")', {
    weight: String(500 + 200 * i),
  }))
  await Promise.all([image.decode(), ...fonts.map(font => font.load())])
  fonts.forEach(font => document.fonts.add(font))
  return image
}

function rule(ctx: Brush, x: number, y: number, width: number, height: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, width, height)
}

function header(ctx: Brush, name: string, count: number, indexed: boolean) {
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ae5d77'
  ctx.font = 'bold 10.5px Georgia, serif'
  ctx.letterSpacing = '2.8px'
  const label = /[涼凉]花みなせ|suzuka\s*minase/i.test(name) ? 'SUZUKA MINASE' : 'SONG COLLECTION'
  const gap = ctx.measureText(label).width / 2 + 10
  ctx.fillText(label, 500, 36)
  for (const x of [500 - gap - 48, 500 + gap]) rule(ctx, x, 36, 48, 1.2, '#dcb57b')
  const parts = [[name, 34, '#573645'], ['の', 25, '#573645'], ['歌枠リスト', 34, '#b73962']] as const
  const heading = parts.map(([text, size, color]) => {
    const font = '900 ' + size + 'px ' + family
    ctx.font = font
    return { text, font, color, width: ctx.measureText(text).width }
  })
  const width = heading.reduce((w, part) => w + part.width, 0)
  ctx.save()
  ctx.translate(500, 71)
  ctx.scale(Math.min(1, 560 / width), 1)
  ctx.textAlign = 'left'
  let x = -width / 2
  for (const part of heading) {
    ctx.font = part.font
    ctx.fillStyle = part.color
    ctx.fillText(part.text, x, 0)
    x += part.width
  }
  ctx.restore()
  ctx.letterSpacing = '1px'
  ctx.font = '700 12px ' + family
  ctx.fillStyle = '#805666'
  ctx.fillText('全' + count + '曲　・　' + (indexed ? 'アーティスト五十音順' : 'アーティスト別'), 500, 108)
  ctx.letterSpacing = '0px'
}

function drawColumn(ctx: Brush, songs: Song[], start: number, left: number, width: number, poster: boolean) {
  const top = 135, bottom = 1341
  const indent = poster ? 27 : 39
  const size = poster ? 13.2 : 18.4
  const titleFont = '700 ' + size + 'px ' + family
  const artistFont = '500 ' + (size * .85) + 'px ' + family
  const measure = (text: string, artist: boolean) => {
    ctx.font = artist ? artistFont : titleFont
    return ctx.measureText(text).width
  }
  const rows = songs.map(song => songLines(song, width - indent - 2, measure))
  const lineHeight = size * 1.22
  const textHeight = rows.reduce((h, lines) => h + lines.length * lineHeight, 0)
  // Reserve all wrapped lines before sharing the remaining space between rows.
  const scale = Math.min(1, (bottom - top - rows.length * 1.5) / Math.max(1, textHeight))
  const space = Math.min(1.1 * size, (bottom - top - textHeight * scale) / Math.max(1, rows.length))
  let y = top
  rows.forEach((lines, i) => {
    const height = lines.length * lineHeight * scale + space
    if (i && i % 5 === 0) rule(ctx, left, y, width, 1, '#e9bdca')
    else if (i) {
      ctx.strokeStyle = '#e9d3d9'
      ctx.lineWidth = .8
      ctx.setLineDash([1, 1.8])
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(left + width, y)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.font = 'bold ' + (poster ? 9.6 : 13.6) + 'px Arial'
    ctx.fillStyle = '#b44869'
    ctx.fillText(String(start + i + 1).padStart(3, '0'), left + indent * .4, y + height / 2, indent * .8)
    ctx.save()
    ctx.translate(left + indent, y + space / 2)
    ctx.scale(scale, scale)
    ctx.textAlign = 'left'
    lines.forEach(({ title, artist }, line) => {
      const baseline = (line + .5) * lineHeight
      ctx.font = titleFont
      ctx.fillStyle = '#483342'
      ctx.fillText(title, 0, baseline)
      const x = ctx.measureText(title).width
      ctx.font = artistFont
      ctx.fillStyle = songs[i].review ? '#ad4a5f' : '#795d6a'
      ctx.fillText(artist, x, baseline)
    })
    ctx.restore()
    y += height
  })
}

// Both the dialog and the file writer consume this same raster. Coordinates use a
// 1000-unit page, independent of window zoom, UI font size and monitor DPI.
export async function renderSongSheet(name: string, source: Song[], mode: SheetMode, page: number) {
  art ??= loadArtwork().catch(error => { art = undefined; throw error })
  const flowers = await art
  const poster = mode === 'poster'
  const songs = orderedSongs(source, order)
  const { pages, ranges } = sheetLayout(songs.length, mode, page)
  const canvas = document.createElement('canvas')
  canvas.width = poster ? 3508 : 2480
  canvas.height = poster ? 4961 : 3508
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.scale(canvas.width / 1000, canvas.height / 1414)
  ctx.textBaseline = 'middle'
  const wash = ctx.createLinearGradient(0, 0, 0, 1414)
  wash.addColorStop(0, '#fff4f6')
  wash.addColorStop(.12, '#fffefd')
  wash.addColorStop(.91, '#fffefd')
  wash.addColorStop(1, '#fff5f8')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, 1000, 1414)
  for (const [margin, radius, stroke, color] of [[16, 27, 1.5, '#e7abb9'], [21, 23, .8, '#ecd4ad']] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = stroke
    ctx.beginPath()
    ctx.roundRect(margin, margin, 1000 - margin * 2, 1414 - margin * 2, radius)
    ctx.stroke()
  }
  ctx.drawImage(flowers, 0, 0, 1000, 1414)
  header(ctx, name, songs.length, songs.every(song => !song.artist || order.includes(song.artist)))
  const margin = poster ? 41 : 52, gutter = poster ? 22 : 35
  const width = (1000 - 2 * margin + gutter) / ranges.length - gutter
  for (const y of [130, 1346]) rule(ctx, margin, y, 1000 - 2 * margin, 1.3, '#df9bac')
  ranges.forEach(({ start, end }, i) => {
    const x = margin + i * (width + gutter)
    if (i) rule(ctx, x - gutter / 2, 137, 1, 1202, '#edc3cc')
    drawColumn(ctx, songs.slice(start, end), start, x, width, poster)
  })
  ctx.font = 'bold 15px Georgia, serif'
  ctx.fillStyle = '#8a4c5e'
  ctx.textAlign = 'center'
  ctx.fillText(String(page+1).padStart(2,'0') + '   /   ' + String(pages).padStart(2,'0'), 500, 1371)
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    canvas.width = 0
    if (blob) resolve(blob)
    else reject(new Error('PNG encoding failed'))
  }, 'image/png'))
}
