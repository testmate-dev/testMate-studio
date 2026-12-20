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

// Types used by the studio's UI components.

import type { FunctionCall, RecordedLine, Suggestion } from '../common/types'
import type { DraftParameter, ParameterLink } from './utils/function-utils'

/** A recorded line in the step list, with the UI's own ID. */
export type UiLine = RecordedLine & { _uiId: string }

/** A function call in the step list, with the UI's own ID (its call ID). */
export type UiCall = FunctionCall & { _uiId: string }

/** An item in the step list. */
export type UiItem = UiLine | UiCall

/** Icon SVG markup by name. */
export type Icons = Record<string, string>

/** Formats a line for display, e.g. `3. click id=save`. */
export type StepTextFunction = (step: RecordedLine, label: string) => string

/** The call whose parameter values are being entered (TMD-14). */
export interface ArgumentEditorState {
  callId: string
  focusIndex: number
  /** changes each time the editor opens, so it restarts */
  token: number
}

/** A link from a suggested parameter to its line, with the line's number. */
export interface ModalParameterLink extends ParameterLink {
  lineLabel?: string
}

/** A parameter handed to the function modal. */
export interface ModalParameter {
  name: string
  type?: string
  link?: ModalParameterLink | null
  originalName?: string
  value?: string
}

/** What the function modal saves: a name, description and parameters. */
export interface FunctionModalValue {
  name: string
  description?: string
  parameters: DraftParameter[]
}

/** The function modal's state in App.vue. */
export interface FunctionModalState {
  show: boolean
  mode: 'create' | 'edit'
  /** edit: the call being edited */
  functionId: string | null
  name: string
  description: string
  parameters: ModalParameter[]
  note: string
  validate: ((value: FunctionModalValue) => string[]) | null
  /** create: the suggestion that opened the modal, if any */
  source: Suggestion | null
}

/** A line shown under an expanded call. */
export interface CallRow {
  key: string
  depth: number
  text: string
  isCall?: boolean
}
