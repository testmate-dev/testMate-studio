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

// Messages passed between the background, the content scripts and the UI.

import browser from 'webextension-polyfill'
import type { Runtime } from 'webextension-polyfill'
import type {
  CommitTrigger,
  FieldContext,
  FunctionDefinition,
  HistoryStatus,
  RecordingItem,
  Suggestion,
  Target,
} from './types'

/**
 * A message from a content script to the background. The recorder's messages
 * are told apart by which flag is set, so every field is optional.
 */
export interface ContentMessage {
  // A recorded line
  command?: string
  target?: Target
  value?: string
  insertBeforeLastCommand?: boolean
  frameLocation?: string
  context?: FieldContext
  // A frame was removed from the page
  frameRemoved?: boolean
  // A new page asks whether to start recording
  attachRecorderRequest?: boolean
  // A page reports its window handle
  setWindowHandle?: boolean
  sessionId?: string
  handle?: string
  // A frame became the one being recorded
  setActiveContext?: boolean
  // A form was committed (TMD-11)
  formCommit?: boolean
  trigger?: CommitTrigger
  groupKey?: string
  // Element selection
  action?: 'select'
  selectTarget?: boolean
  attachSelectorRequest?: boolean
}

/** A message from the background to a content script. */
export interface BackgroundMessage {
  attachRecorder?: boolean
  detachRecorder?: boolean
  recalculateFrameLocation?: boolean
  recordNotification?: boolean
  command?: string
  target?: Target
  value?: string
  action?: 'select'
  selecting?: boolean
}

/** Options for starting a recording. */
export interface StartOptions {
  clearSiteData?: boolean
}

/** A request from the studio UI to the background. */
export type StudioRequest =
  | { tmsStudio: 'start'; url: string; sessionId?: string; clearSiteData?: boolean }
  | { tmsStudio: 'stop' }
  | { tmsStudio: 'pause' }
  | { tmsStudio: 'resume' }
  | { tmsStudio: 'status' }
  | { tmsStudio: 'steps' }
  | { tmsStudio: 'clear' }
  | { tmsStudio: 'replaceSteps'; steps: unknown[]; functions?: unknown[]; label?: string }
  | { tmsStudio: 'undo' }
  | { tmsStudio: 'redo' }
  | { tmsStudio: 'resolveSuggestion'; id: string; outcome: 'dismissed' | 'accepted' }
  | { tmsStudio: 'clearSiteData'; url: string }

/** The recording state reported by `status`. */
export interface RecordingStatus {
  isRecording: boolean
  isPaused: boolean
  sessionId: string | null
  count: number
}

/** The recording reported by `steps`. */
export interface RecordingSnapshot {
  steps: RecordingItem[]
  functions: FunctionDefinition[]
  suggestion: Suggestion | null
  // What undo and redo would do (TMD-15)
  history: HistoryStatus
}

/** A notification from the background to the studio UI. */
export interface StudioEvent {
  tmsStudioEvent: 'updated'
  reason: string
}

/**
 * Handles a runtime message. Returns true to answer later with
 * sendResponse, a promise to answer with its value, or nothing.
 */
export type MessageHandler = (
  message: unknown,
  sender: Runtime.MessageSender,
  sendResponse: (response?: unknown) => void
) => true | void | Promise<unknown>

/**
 * Adds a runtime message listener. The polyfill's types describe each way of
 * answering as a separate listener type; ours may use any of them.
 */
export function addMessageListener(handler: MessageHandler): void {
  browser.runtime.onMessage.addListener(handler as Runtime.OnMessageListener)
}

/** Reads a message as the given type when it is an object, otherwise null. */
export function asMessage<T extends object>(message: unknown): Partial<T> | null {
  return message && typeof message === 'object' ? (message as Partial<T>) : null
}
