import type { Note } from '../../types'
import { isRecord, safeJsonParse } from '../../utils/safeJson'

export interface NotePart {
  id: string
  json: object
  text: string
}

function plainDoc(text: string) {
  return {
    type: 'doc',
    content: text.split(/\r?\n/).map(line => line
      ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
      : { type: 'paragraph' }),
  }
}

export function newPart(id: string = crypto.randomUUID()): NotePart {
  return { id, json: plainDoc(''), text: '' }
}

// The root remains a TipTap document. Strip our metadata before editing it so a
// ProseMirror update can't silently discard the other documents on save.
export function readNoteParts(note: Pick<Note, 'content' | 'plain_text'>): NotePart[] {
  const raw = safeJsonParse<unknown>(note.content, null)
  const text = note.plain_text || ''
  if (!isRecord(raw)) return [{ id: 'main', json: plainDoc(text), text }]
  const { reflections, ...doc } = raw
  const parts: NotePart[] = [{ id: 'main', json: doc.type === 'doc' ? doc : plainDoc(text), text }]
  if (!Array.isArray(reflections)) return parts
  const ids = new Set(['main'])
  for (const part of reflections) {
    if (!isRecord(part) || typeof part.text !== 'string') continue
    let id = typeof part.id === 'string' && part.id ? part.id : 'part-' + parts.length
    while (ids.has(id)) id += '-'
    ids.add(id)
    parts.push({ id, text: part.text, json: isRecord(part.json) && part.json.type === 'doc' ? part.json : plainDoc(part.text) })
  }
  return parts
}

// Only the main text feeds lists, recap cards and direct journal drops.
// Existing note searches include content, so side reflections remain searchable.
export function writeNoteParts([main, ...others]: NotePart[]) {
  // Keep mounted editors keyed by document when swapping. Only the persisted
  // primary document reserves the 'main' id.
  const reflections = others.map(part => part.id === 'main' ? { ...part, id: main.id } : part)
  return {
    content: JSON.stringify(reflections.length ? { ...main.json, reflections } : main.json),
    plain_text: main.text,
  }
}

export function promotePart(parts: NotePart[], index: number) {
  if (!parts[index] || !index) return parts
  return parts.map((part, i) => i === 0 ? parts[index] : i === index ? parts[0] : part)
}

export function moveSide(parts: NotePart[], from: number, offset: -1 | 1) {
  const to = from + offset
  if (from < 1 || to < 1 || !parts[from] || !parts[to]) return parts
  const next = [...parts]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
