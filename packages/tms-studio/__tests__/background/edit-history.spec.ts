// Copyright 2026 testMate
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import EditHistory, { HISTORY_LIMIT, diffItems } from '../../src/background/edit-history'
import type { EditState } from '../../src/background/edit-history'
import type { FunctionCall, FunctionDefinition, RecordedLine, RecordingItem } from '../../src/common/types'

const line = (command: string, locator = 'id=x', value = ''): RecordedLine => ({
  command,
  target: [[locator]],
  value,
})
const call = (id: string, collapsed = false): FunctionCall => ({
  type: 'function',
  id,
  functionId: 'fn-a',
  collapsed,
  arguments: {},
})
const fnA: FunctionDefinition = { id: 'fn-a', name: 'a', description: '', parameters: [], steps: [line('click')] }
const state = (items: RecordingItem[], functions: FunctionDefinition[] = []): EditState => ({ items, functions })

describe('diffItems', () => {
  it('finds the changed run', () => {
    const a = [line('open'), line('click'), line('type')]
    expect(diffItems(a, [...a, line('submit')])).toEqual({ start: 3, removed: 0, inserted: 1 })
    expect(diffItems(a, [a[0], a[2]])).toEqual({ start: 1, removed: 1, inserted: 0 })
    expect(diffItems(a, [a[0], line('select'), a[2]])).toEqual({ start: 1, removed: 1, inserted: 1 })
  })

  it('compares by content, not identity', () => {
    expect(diffItems([line('open')], [line('open')])).toBe(null)
  })

  it('treats collapsing a function as no change', () => {
    expect(diffItems([call('c1')], [call('c1', true)])).toBe(null)
  })
})

describe('EditHistory', () => {
  it('undoes and redoes a recorded line', () => {
    const history = new EditHistory()
    const before = state([line('open')])
    const after = state([line('open'), line('click')])
    expect(history.record('Record click', before, after)).toBe(true)
    expect(history.status()).toEqual({ canUndo: true, canRedo: false, undoLabel: 'Record click', redoLabel: null })

    const undone = history.undo(after)
    expect(undone).toEqual(before)
    expect(history.status()).toMatchObject({ canUndo: false, canRedo: true, redoLabel: 'Record click' })

    expect(history.redo(undone!)).toEqual(after)
  })

  it('walks back through several changes in order', () => {
    const history = new EditHistory()
    const s0 = state([line('open'), line('click'), line('type')])
    const s1 = state([s0.items[0], s0.items[2]]) // delete
    const s2 = state([s0.items[2], s0.items[0]]) // move
    history.record('Delete line', s0, s1)
    history.record('Move line', s1, s2)
    const back1 = history.undo(s2)!
    expect(back1).toEqual(s1)
    expect(history.undo(back1)).toEqual(s0)
    expect(history.undo(s0)).toBe(null)
  })

  it('restores the function library with the lines', () => {
    const history = new EditHistory()
    const before = state([line('click')])
    const after = state([call('c1')], [fnA])
    history.record('Create function', before, after)
    expect(history.undo(after)).toEqual(before)
    expect(history.redo(before)).toEqual(after)
  })

  it('records a change to the library alone', () => {
    const history = new EditHistory()
    const items = [call('c1')]
    const renamed = { ...fnA, name: 'b' }
    expect(history.record('Rename function', state(items, [fnA]), state(items, [renamed]))).toBe(true)
    expect(history.undo(state(items, [renamed]))).toEqual(state(items, [fnA]))
  })

  it('ignores changes that are not edits', () => {
    const history = new EditHistory()
    expect(history.record('Collapse function', state([call('c1')], [fnA]), state([call('c1', true)], [fnA]))).toBe(false)
    expect(history.status().canUndo).toBe(false)
  })

  it('forgets undone changes once a new change is made', () => {
    const history = new EditHistory()
    const s0 = state([])
    const s1 = state([line('open')])
    history.record('Record open', s0, s1)
    history.undo(s1)
    history.record('Record click', s0, state([line('click')]))
    expect(history.status()).toMatchObject({ canRedo: false, undoLabel: 'Record click' })
  })

  it('keeps at most HISTORY_LIMIT changes', () => {
    const history = new EditHistory()
    let items: RecordingItem[] = []
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      const next = [...items, line('click', `id=${i}`)]
      history.record(`Record ${i}`, state(items), state(next))
      items = next
    }
    expect(history.undoStack).toHaveLength(HISTORY_LIMIT)
    expect(history.undoStack[0].label).toBe('Record 5')
  })

  it('resets when the recording no longer matches the history', () => {
    const history = new EditHistory()
    history.record('Record click', state([]), state([line('click')]))
    expect(history.undo(state([line('type')]))).toBe(null)
    expect(history.status().canUndo).toBe(false)
  })

  it('round-trips through serialize/restore and drops invalid entries', () => {
    const history = new EditHistory()
    history.record('Record open', state([]), state([line('open')]))
    const copy = new EditHistory()
    const saved = JSON.parse(JSON.stringify(history.serialize()))
    copy.restore({ ...saved, redo: [{ label: 'bad' }] })
    expect(copy.undoStack).toEqual(history.undoStack)
    expect(copy.redoStack).toEqual([])
    expect(copy.undo(state([line('open')]))).toEqual(state([]))
    copy.restore(undefined)
    expect(copy.status().canUndo).toBe(false)
  })
})
