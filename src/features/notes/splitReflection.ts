import { getText, getTextSerializersFromSchema } from '@tiptap/core'
import type { EditorState } from '@tiptap/pm/state'
import type { NotePart } from './noteParts'

// Include the ancestors of partial selections: an inline selection needs its
// paragraph, and list items need their enclosing list to form a valid document.
export function splitReflection(state: EditorState) {
  const { from, to, empty } = state.selection
  if (empty) return null
  const content = state.doc.slice(from, to, true).content
  if (!state.doc.type.validContent(content)) return null
  const doc = state.doc.type.createChecked(null, content)
  const text = getText(doc, { textSerializers: getTextSerializersFromSchema(state.schema) })
  if (!text.trim()) return null
  const part: NotePart = { id: crypto.randomUUID(), json: doc.toJSON(), text }
  return { part, transaction: state.tr.deleteSelection() }
}
