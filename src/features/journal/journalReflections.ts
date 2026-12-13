import type { Note, JournalDraftItem } from '../../types'
import { getJournalMaterialDefinition, getMaterialSnapshot } from './journalMaterials'
import { createNoteCardStylePayload } from './journalItemStyles'

export interface ReflectionClip { index: number; text: string }

// The main card retains its note link. Clips are editable paper snapshots, so
// several can coexist with the main card despite the page's unique note ID.
export function stageReflections(items: JournalDraftItem[], note: Note, clips: ReflectionClip[]) {
  const paper = getJournalMaterialDefinition('memo-pink')!
  const next = [...items]
  let zIndex = Math.max(0, ...items.map(item => item.zIndex))
  for (const { index, text } of clips) {
    if (!text.trim()) continue
    if (index === 0 && next.some(item => item.itemType === 'note' && item.sourceId === note.id)) continue
    const base = { draftId: crypto.randomUUID(), x: 0, y: 0, staged: true, zIndex: ++zIndex, rotation: -2 }
    next.push(index === 0 ? {
      ...base, itemType: 'note', sourceId: note.id, width: 260, height: 178,
      stylePayload: createNoteCardStylePayload(note, { backgroundColor: '#fff7d6', bodyText: text }),
    } : {
      ...base, itemType: 'material', materialId: paper.id, materialSnapshot: getMaterialSnapshot(paper),
      width: 240, height: 150,
      stylePayload: JSON.stringify({
        ...paper.defaultStyle, reflectionIndex: index, reflectionDate: note.created_at,
        noteCard: { titleText: note.title, bodyText: text },
      }),
    })
  }
  return next
}
