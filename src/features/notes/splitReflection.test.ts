import { getSchema } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { expect, it } from 'vitest'
import { editorExtensions } from '../../components/editor/extensions'
import { splitReflection } from './splitReflection'

const schema = getSchema(editorExtensions)

function select(lines: string[], from: number, to: number) {
  const marks = [schema.mark('bold'), schema.mark('textStyle', { color: '#9052fc' })]
  const doc = schema.node('doc', null, lines.map(line =>
    schema.node('paragraph', null, schema.text(line, marks))))
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) })
}

it('moves just the selected text with its inline formatting into a new document', () => {
  const state = select(['ABCDEF'], 2, 5)
  const { part, transaction } = splitReflection(state)!
  expect(part.text).toBe('BCD')
  const doc = schema.nodeFromJSON(part.json)
  doc.check()
  expect(doc.firstChild!.firstChild!.marks).toEqual(state.doc.firstChild!.firstChild!.marks)
  expect(state.apply(transaction).doc.textContent).toBe('AEF')
})

it('preserves paragraph boundaries when splitting across two paragraphs', () => {
  const state = select(['abc', 'def'], 2, 8)
  const { part, transaction } = splitReflection(state)!
  const doc = schema.nodeFromJSON(part.json)
  doc.check()
  expect(doc.childCount).toBe(2)
  expect(doc.firstChild!.textContent).toBe('bc')
  expect(doc.lastChild!.textContent).toBe('de')
  expect(state.apply(transaction).doc.textContent).toBe('af')
})

it('leaves the note intact for caret and whitespace-only selections', () => {
  expect(splitReflection(select(['abc'], 2, 2))).toBeNull()
  expect(splitReflection(select(['a b'], 2, 3))).toBeNull()
})
