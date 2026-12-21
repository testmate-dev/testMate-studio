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

// Data shared by the background, content scripts and UI.

/** One way to find an element: the locator and the name of its strategy. */
export type LocatorEntry = [locator: string, strategy?: string]

/** A recorded line's target: a list of alternative locators, best first. */
export type Target = string | LocatorEntry[]

/**
 * What the content script knows about the field a line acted on (see
 * content/form-context.ts). Never includes the field's value.
 */
export interface FieldContext {
  fieldName?: string
  fieldType?: string
  autocomplete?: string
  label?: string
  step?: string
  groupKey?: string
  groupLabel?: string
  groupKind?: string
  isFillable?: boolean
  isButton?: boolean
  submitsForm?: boolean
}

/** A recorded line, e.g. a click or typing into a field. */
export interface RecordedLine {
  type?: undefined
  command: string
  target: Target
  value: string
  insertBeforeLastCommand?: boolean
  context?: FieldContext
}

/** Parameter values of a function call, by parameter name. */
export type CallArguments = Record<string, string>

/** A call to a function in the recording's function library. */
export interface FunctionCall {
  type: 'function'
  id: string
  functionId: string
  collapsed?: boolean
  arguments: CallArguments
}

/** A recording is a list of recorded lines and function calls. */
export type RecordingItem = RecordedLine | FunctionCall

export interface FunctionParameter {
  name: string
  type?: string
}

/** A definition in the recording's function library. */
export interface FunctionDefinition {
  id: string
  name: string
  description: string
  parameters: FunctionParameter[]
  steps: RecordingItem[]
}

/** Something that closed a form run (TMD-11). */
export type CommitTrigger = 'submit' | 'removed' | 'navigation' | 'click'

/** A function suggestion the studio offers (TMD-11, TMD-12). */
export interface Suggestion {
  id: string
  kind: 'form' | 'match' | 'wrap'
  start: number
  end: number
  signature: string
  fingerprint: string
  /** form: suggested function name and the form's label */
  name?: string
  groupLabel?: string
  /** match: the matched function and the call's arguments */
  functionId?: string
  arguments?: CallArguments
  /** wrap: the functions called in sequence, and how often */
  functionIds?: string[]
  count?: number
}

/** Result of a studio API call. */
export type ApiResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string }

/** What undo and redo would do (TMD-15). */
export interface HistoryStatus {
  canUndo: boolean
  canRedo: boolean
  // What undo or redo would change, e.g. "Delete 2 lines"
  undoLabel: string | null
  redoLabel: string | null
}
