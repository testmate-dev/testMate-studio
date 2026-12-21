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

// Undo and redo for the recording (TMD-15)

import type { FunctionDefinition, HistoryStatus, RecordingItem } from '../common/types'

/** The part of the studio's state that undo and redo restore. */
export interface EditState {
  items: RecordingItem[]
  functions: FunctionDefinition[]
}

/**
 * One change, kept as the run of items it replaced rather than a copy of the
 * whole recording: the history is saved to storage on every recorded line.
 */
export interface HistoryEntry {
  label: string
  // Where the changed run starts
  start: number
  // The run before and after the change
  before: RecordingItem[]
  after: RecordingItem[]
  // The library before and after, only when the change touched it
  functionsBefore?: FunctionDefinition[]
  functionsAfter?: FunctionDefinition[]
}

/** The history as saved in storage. */
export interface HistoryState {
  undo: HistoryEntry[]
  redo: HistoryEntry[]
}

/** Changes kept; the oldest are dropped past this. */
export const HISTORY_LIMIT = 100

// Collapsing a function only changes how it is shown, so it is not an edit
const comparable = (item: RecordingItem) => {
  if (item.type !== 'function') return JSON.stringify(item)
  const { collapsed: _collapsed, ...rest } = item
  return JSON.stringify(rest)
}

const sameItem = (a: RecordingItem, b: RecordingItem) => a === b || comparable(a) === comparable(b)

const sameFunctions = (a: FunctionDefinition[], b: FunctionDefinition[]) =>
  a.length === b.length && a.every((fn, i) => fn === b[i] || JSON.stringify(fn) === JSON.stringify(b[i]))

/**
 * Finds the run of items that changed between two recordings.
 *
 * @returns the run's start and its length before and after, or null when
 * the items are the same
 */
export function diffItems(
  prev: RecordingItem[],
  next: RecordingItem[]
): { start: number; removed: number; inserted: number } | null {
  let start = 0
  const shorter = Math.min(prev.length, next.length)
  while (start < shorter && sameItem(prev[start], next[start])) start++
  if (start === prev.length && start === next.length) return null
  let prevEnd = prev.length
  let nextEnd = next.length
  while (prevEnd > start && nextEnd > start && sameItem(prev[prevEnd - 1], next[nextEnd - 1])) {
    prevEnd--
    nextEnd--
  }
  return { start, removed: prevEnd - start, inserted: nextEnd - start }
}

const isEntry = (value: unknown): value is HistoryEntry => {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<HistoryEntry>
  return (
    typeof entry.label === 'string' &&
    typeof entry.start === 'number' &&
    entry.start >= 0 &&
    Array.isArray(entry.before) &&
    Array.isArray(entry.after) &&
    (entry.functionsBefore === undefined || Array.isArray(entry.functionsBefore)) &&
    (entry.functionsAfter === undefined || Array.isArray(entry.functionsAfter))
  )
}

/**
 * The recording's undo and redo stacks. Every change to the recording goes
 * through {@link EditHistory#record}, so each entry's run lines up with the
 * recording it is undone or redone on.
 */
export default class EditHistory {
  undoStack: HistoryEntry[] = []
  redoStack: HistoryEntry[] = []

  /**
   * Adds a change to the history and forgets anything undone before it.
   *
   * @param label what the change did, e.g. "Delete line"
   * @param prev the state before the change
   * @param next the state after it
   * @returns whether the change was an edit (and so was added)
   */
  record(label: string, prev: EditState, next: EditState): boolean {
    const diff = diffItems(prev.items, next.items)
    const functionsChanged = !sameFunctions(prev.functions, next.functions)
    if (!diff && !functionsChanged) return false
    const start = diff ? diff.start : 0
    const entry: HistoryEntry = {
      label,
      start,
      before: diff ? prev.items.slice(start, start + diff.removed) : [],
      after: diff ? next.items.slice(start, start + diff.inserted) : [],
    }
    if (functionsChanged) {
      entry.functionsBefore = prev.functions.slice()
      entry.functionsAfter = next.functions.slice()
    }
    this.undoStack.push(entry)
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift()
    this.redoStack = []
    return true
  }

  /**
   * Undoes the latest change.
   *
   * @returns the state before it, or null when there is nothing to undo (or
   * the history no longer lines up with the recording, which resets it)
   */
  undo(current: EditState): EditState | null {
    const entry = this.undoStack.pop()
    if (!entry) return null
    const state = this.apply(current, entry.start, entry.after, entry.before, entry.functionsBefore)
    if (state) this.redoStack.push(entry)
    return state
  }

  /** Redoes the latest undone change; see {@link EditHistory#undo}. */
  redo(current: EditState): EditState | null {
    const entry = this.redoStack.pop()
    if (!entry) return null
    const state = this.apply(current, entry.start, entry.before, entry.after, entry.functionsAfter)
    if (state) this.undoStack.push(entry)
    return state
  }

  private apply(
    current: EditState,
    start: number,
    expected: RecordingItem[],
    replacement: RecordingItem[],
    functions: FunctionDefinition[] | undefined
  ): EditState | null {
    const run = current.items.slice(start, start + expected.length)
    if (run.length !== expected.length || !run.every((item, i) => sameItem(item, expected[i]))) {
      // Something changed the recording without going through the history
      this.reset()
      return null
    }
    return {
      items: [
        ...current.items.slice(0, start),
        ...replacement,
        ...current.items.slice(start + expected.length),
      ],
      functions: functions ? functions.slice() : current.functions.slice(),
    }
  }

  /** @returns whether undo and redo are possible, and what they would do */
  status(): HistoryStatus {
    const undo = this.undoStack[this.undoStack.length - 1]
    const redo = this.redoStack[this.redoStack.length - 1]
    return {
      canUndo: !!undo,
      canRedo: !!redo,
      undoLabel: undo ? undo.label : null,
      redoLabel: redo ? redo.label : null,
    }
  }

  reset() {
    this.undoStack = []
    this.redoStack = []
  }

  serialize(): HistoryState {
    return { undo: this.undoStack.slice(), redo: this.redoStack.slice() }
  }

  /** Restores a saved history, leaving out entries that are not valid. */
  restore(state: Partial<HistoryState> | null | undefined) {
    const entries = (value: unknown) =>
      (Array.isArray(value) ? value : []).filter(isEntry).slice(-HISTORY_LIMIT)
    this.undoStack = entries(state && state.undo)
    this.redoStack = entries(state && state.redo)
  }
}
