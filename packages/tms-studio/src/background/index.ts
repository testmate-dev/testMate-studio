// Licensed to the Software Freedom Conservancy (SFC) under one
// or more contributor license agreements.  See the NOTICE file
// distributed with this work for additional information
// regarding copyright ownership.  The SFC licenses this file
// to you under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License.  You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.
//
// Derived from Selenium IDE (https://github.com/SeleniumHQ/selenium-ide),
// packages/side-recorder/src/background/index.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import eio from 'engine.io-client'
import browser from 'webextension-polyfill'
import type { BrowsingData, Tabs, WebNavigation } from 'webextension-polyfill'
import BackgroundRecorder from './recorder'
import type { RecorderState } from './recorder'
import WindowSession from './window-session'
import type { WindowSessionState } from './window-session'
import { select, cancelSelect } from './select'
import SuggestionEngine from './suggestion-engine'
import type { SuggestionState } from './suggestion-engine'
import EditHistory from './edit-history'
import type { EditState, HistoryState } from './edit-history'
import { isFunctionItem, migrateLegacyFunctions } from '../common/function-model'
import { UI_WINDOW_SIZE_KEY, windowSizeToOpen } from '../common/ui-window'
import { addMessageListener, asMessage } from '../common/messages'
import type {
  ContentMessage,
  RecordingSnapshot,
  RecordingStatus,
  StartOptions,
  StudioEvent,
  StudioRequest,
} from '../common/messages'
import type {
  ApiResult,
  CallArguments,
  CommitTrigger,
  FieldContext,
  FunctionDefinition,
  FunctionParameter,
  RecordedLine,
  RecordingItem,
  Target,
} from '../common/types'

declare global {
  // Set in assets/config.js to point the recorder at another socket server
  // eslint-disable-next-line no-var
  var socketUrl: string | undefined
  // eslint-disable-next-line no-var
  var hasRecorded: boolean | undefined
  // eslint-disable-next-line no-var
  var recorder: BackgroundRecorder
  // eslint-disable-next-line no-var
  var tmsApi: typeof api
}

/** The engine.io socket; readyState is missing from its type definitions. */
type EngineSocket = eio.Socket & { readyState?: string }

/** A message from the socket server. */
type SocketMessage =
  | { type: 'attach'; payload: { sessionId: string; hasRecorded?: boolean } }
  | { type: 'detach'; payload?: unknown }
  | { type: 'select'; payload: { sessionId: string; windowName: string } }
  | { type: 'cancelSelect'; payload?: unknown }

/** The studio's state as saved in storage. */
interface SavedState {
  recordedSteps: unknown[]
  functions: FunctionDefinition[]
  suggestions: SuggestionState
  history: HistoryState
  activeSessionId: string | null
  isPaused: boolean
  isRecording: boolean
  uiWindowId: number | null
  hasRecorded: boolean
  recorder?: RecorderState
  windowSession: WindowSessionState
}

const STORAGE_KEY = 'tms:studioState'

let socket: EngineSocket | null = null
let socketListenersReady = false
const windowSession = new WindowSession()
const recordedSteps: RecordingItem[] = []
// The recording's function library (definitions that recorded items call)
const functionLibrary: FunctionDefinition[] = []
const suggestions = new SuggestionEngine()
// Undo and redo (TMD-15)
const history = new EditHistory()
let activeSessionId: string | null = null
let isRecording = false
let isPaused = false
let uiWindowId: number | null = null

const errorMessage = (error: unknown) =>
  error && (error as Error).message ? (error as Error).message : String(error)

function getSocket(): EngineSocket {
  if (!socket) {
    // WebSocket only: the default polling transport falls back to JSONP,
    // which needs `document` and breaks in Chrome's MV3 service worker.
    socket = eio(globalThis.socketUrl || 'ws://localhost:4445', {
      transports: ['websocket'],
    }) as EngineSocket
  }
  const current = socket
  if (!socketListenersReady) {
    socketListenersReady = true
    current.on('open', () => {
      current.on('message', data => {
        const { type, payload } = JSON.parse(String(data)) as SocketMessage
        if (type === 'attach') {
          attach(payload)
        } else if (type === 'detach') {
          detach()
        } else if (type === 'select') {
          selectElement(payload.sessionId, payload.windowName)
            .then(result => {
              return current.send(
                JSON.stringify({
                  type: 'select',
                  payload: {
                    result,
                  },
                })
              )
            })
            .catch(error => {
              return current.send(
                JSON.stringify({
                  type: 'select',
                  payload: {
                    error: true,
                    message: errorMessage(error),
                  },
                })
              )
            })
        } else if (type === 'cancelSelect') {
          cancelSelect()
        }
      })
    })
  }
  return current
}

// === State Persistence ===

const snapshotState = (): SavedState => ({
  recordedSteps: recordedSteps.slice(),
  functions: functionLibrary.slice(),
  suggestions: suggestions.serialize(),
  history: history.serialize(),
  activeSessionId,
  isPaused,
  isRecording,
  uiWindowId,
  hasRecorded: !!globalThis.hasRecorded,
  // Which windows/tabs belong to the recording; only meaningful until the
  // browser restarts, so only restored from session storage
  recorder: globalThis.recorder ? globalThis.recorder.serialize() : undefined,
  windowSession: windowSession.serialize(),
})

// Session storage survives the background being unloaded when idle (Chrome's
// service worker, Firefox's event page) but is cleared on browser restart.
async function syncSessionState() {
  try {
    await browser.storage.session.set({ [STORAGE_KEY]: snapshotState() })
  } catch (e) {
    // best-effort
  }
}

// Local storage keeps the recording across browser restarts until it is
// cleared with the Clear button (or a new recording starts).
async function persistState() {
  try {
    await browser.storage.local.set({ [STORAGE_KEY]: snapshotState() })
  } catch (e) {
    // best-effort
  }
  await syncSessionState()
}

async function clearSavedState() {
  try {
    await browser.storage.local.remove(STORAGE_KEY)
  } catch (e) {
    // best-effort
  }
  await syncSessionState()
}

/**
 * @returns the saved state (as stored, so possibly from an older version)
 * and whether it came from session storage (i.e. the browser has not
 * restarted since it was saved)
 */
async function readSavedState(): Promise<{
  saved: Partial<SavedState> | undefined
  fromSession: boolean
}> {
  try {
    const sessionResult = await browser.storage.session.get(STORAGE_KEY)
    if (sessionResult[STORAGE_KEY]) {
      return { saved: sessionResult[STORAGE_KEY] as Partial<SavedState>, fromSession: true }
    }
  } catch (e) {
    // fall through to local storage
  }
  const localResult = await browser.storage.local.get(STORAGE_KEY)
  const saved = localResult[STORAGE_KEY] as Partial<SavedState> | undefined
  if (saved) await browser.storage.local.remove(STORAGE_KEY)
  return { saved, fromSession: false }
}

async function restoreState() {
  try {
    const { saved, fromSession } = await readSavedState()
    if (!saved || !Array.isArray(saved.recordedSteps)) return

    // Steps recorded while restore was in flight came after the saved ones
    const recordedDuringRestore = recordedSteps.length > 0
    const migrated = migrateLegacyFunctions(
      saved.recordedSteps,
      Array.isArray(saved.functions) ? saved.functions : []
    )
    recordedSteps.unshift(...migrated.items)
    functionLibrary.unshift(...migrated.functions)
    suggestions.restore(saved.suggestions)
    // The saved history does not know about lines recorded since
    if (recordedDuringRestore) history.reset()
    else history.restore(saved.history)
    activeSessionId = saved.activeSessionId || null
    isPaused = saved.isPaused || false
    isRecording = saved.isRecording || false
    uiWindowId = saved.uiWindowId || null
    if (fromSession) {
      // The background was unloaded mid-session: reattach to the recording
      globalThis.hasRecorded = !!saved.hasRecorded
      windowSession.restore(saved.windowSession)
      globalThis.recorder.restore(saved.recorder)
    }

    await syncSessionState()
    notifyUiUpdate('restore')
  } catch (e) {
    // best-effort
  }
}

// Restore any previously saved state on startup; message handlers wait on it
const stateRestored = restoreState()

const notifyUiUpdate = (reason: string) => {
  const event: StudioEvent = { tmsStudioEvent: 'updated', reason }
  browser.runtime.sendMessage(event).catch(() => {})
}

const record = (
  command: string,
  target: Target,
  value: string,
  insertBeforeLastCommand?: boolean,
  context?: FieldContext
) => {
  if (isPaused) return
  globalThis.hasRecorded = true
  const payload = {
    type: 'record',
    payload: {
      command,
      target,
      value,
      insertBeforeLastCommand,
    },
  }
  // Field context is studio-only; the socket payload keeps its existing shape
  const sanitizedContext = sanitizeContext(context)
  const before = editState()
  recordedSteps.push(
    sanitizedContext ? { ...payload.payload, context: sanitizedContext } : payload.payload
  )
  history.record(`Record ${command}`, before, editState())
  suggestions.afterRecord(recordedSteps, functionLibrary)
  syncSessionState()
  notifyUiUpdate('record')
  if (getSocket() && getSocket().readyState === 'open') {
    getSocket().send(JSON.stringify(payload))
  }
}

const recordOpensWindow = (windowHandleName: string) => {
  const payload = {
    type: 'recordOpensWindow',
    payload: {
      windowHandleName,
    },
  }
  if (getSocket() && getSocket().readyState === 'open') {
    getSocket().send(JSON.stringify(payload))
  }
}

const hasRecorded = () => !!globalThis.hasRecorded

globalThis.recorder = new BackgroundRecorder(
  windowSession,
  record,
  recordOpensWindow,
  hasRecorded
)
globalThis.recorder.waitUntilRestored(stateRestored)

const attach = ({
  sessionId,
  hasRecorded: hasRecordedFlag = false,
}: {
  sessionId: string
  hasRecorded?: boolean
}) => {
  globalThis.hasRecorded = hasRecordedFlag
  activeSessionId = sessionId
  isRecording = true
  isPaused = false
  notifyUiUpdate('attach')
  return globalThis.recorder.attach(sessionId).finally(syncSessionState)
}

const detach = () => {
  isRecording = false
  isPaused = false
  activeSessionId = null
  notifyUiUpdate('detach')
  return globalThis.recorder.detach().finally(syncSessionState)
}

const normalizeUrl = (rawUrl: string | null | undefined) => {
  if (!rawUrl || !rawUrl.trim()) return 'about:blank'
  const trimmed = rawUrl.trim()
  if (/^https?:\/\//i.test(trimmed) || /^about:/i.test(trimmed)) {
    return trimmed
  }
  return `https://${trimmed}`
}

const clearSiteData = async (rawUrl: string | null | undefined): Promise<ApiResult> => {
  if (!browser.browsingData || typeof browser.browsingData.remove !== 'function') {
    return { ok: false, error: 'browsingData API is unavailable.' }
  }

  const normalizedUrl = normalizeUrl(rawUrl)
  let hostname: string
  let origin: string
  try {
    const parsed = new URL(normalizedUrl)
    origin = parsed.origin
    hostname = parsed.hostname
  } catch (error) {
    return { ok: false, error: `Invalid URL for clearing site data: ${rawUrl}` }
  }

  try {
    const dataToRemove = {
      cookies: true,
      indexedDB: true,
      localStorage: true,
    }

    const hostnameCandidates = new Set<string>()
    const addHostname = (value: string) => {
      if (!value || value === 'localhost') return
      hostnameCandidates.add(value)
    }

    addHostname(hostname)
    if (hostname.startsWith('www.')) {
      addHostname(hostname.slice(4))
    } else {
      addHostname(`www.${hostname}`)
    }

    const parts = hostname.split('.').filter(Boolean)
    if (parts.length >= 2) {
      addHostname(parts.slice(-2).join('.'))
    }

    const originCandidates = new Set([origin])
    hostnameCandidates.forEach(host => {
      originCandidates.add(`https://${host}`)
      originCandidates.add(`http://${host}`)
    })

    try {
      await browser.browsingData.remove(
        {
          since: 0,
          hostnames: Array.from(hostnameCandidates),
        },
        dataToRemove
      )
    } catch (hostnamesError) {
      // Chromium takes origins instead of hostnames; the polyfill's types
      // only describe Firefox's options
      const byOrigin = { since: 0, origins: Array.from(originCandidates) }
      await browser.browsingData.remove(byOrigin as BrowsingData.RemovalOptions, dataToRemove)
    }

    if (typeof browser.browsingData.removeCache === 'function') {
      await browser.browsingData.removeCache({ since: 0 })
    } else {
      await browser.browsingData.remove(
        {
          since: 0,
        },
        {
          cache: true,
        }
      )
    }

    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error),
    }
  }
}

const waitForTabReady = (tabId: number) =>
  new Promise<void>(resolve => {
    let done = false
    const timeout = setTimeout(() => {
      if (done) return
      done = true
      browser.tabs.onUpdated.removeListener(listener)
      resolve()
    }, 5000)
    const listener = (updatedTabId: number, changeInfo: Tabs.OnUpdatedChangeInfoType) => {
      if (updatedTabId !== tabId) return
      if (changeInfo.status === 'complete') {
        if (done) return
        done = true
        clearTimeout(timeout)
        browser.tabs.onUpdated.removeListener(listener)
        resolve()
      }
    }
    browser.tabs.onUpdated.addListener(listener)
  })

const startRecording = async (
  url: string,
  sessionIdOverride?: string,
  options: StartOptions = {}
): Promise<ApiResult<{ sessionId: string }>> => {
  const sessionId =
    sessionIdOverride ||
    `tms-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`
  const startUrl = normalizeUrl(url)
  const startHostname = (() => {
    try {
      return new URL(startUrl).hostname
    } catch (e) {
      return null
    }
  })()

  if (options.clearSiteData === true) {
    const preClearResult = await clearSiteData(startUrl)
    if (!preClearResult.ok) {
      return preClearResult
    }
  }

  const win = await browser.windows.create({
    url: startUrl,
    type: 'normal',
    focused: true,
    state: 'maximized',
  })
  const tabs = await browser.tabs.query({
    windowId: win.id,
    active: true,
  })
  const tab = tabs[0]
  if (!tab || tab.id === undefined) {
    return { ok: false, error: 'No active tab found in new window.' }
  }
  const tabId = tab.id

  await waitForTabReady(tabId)

  if (options.clearSiteData === true) {
    const liveTab = await browser.tabs.get(tabId)
    const finalUrl = liveTab && liveTab.url ? liveTab.url : startUrl
    let finalHostname: string | null
    try {
      finalHostname = new URL(finalUrl).hostname
    } catch (e) {
      finalHostname = null
    }

    if (finalHostname && finalHostname !== startHostname) {
      const postClearResult = await clearSiteData(finalUrl)
      if (!postClearResult.ok) {
        return postClearResult
      }

      await browser.tabs.reload(tabId, {
        bypassCache: true,
      })
      await waitForTabReady(tabId)
    }
  }

  globalThis.hasRecorded = false
  // Each recording starts fresh; functions are scoped to the current
  // recording until the WebUI provides a project function library
  resetRecording()
  // attachWithTab is a no-op while still attached, which would leave the new
  // window unregistered and its lines ignored
  if (globalThis.recorder.attached) await globalThis.recorder.detach()
  activeSessionId = sessionId
  isRecording = true
  isPaused = false
  await globalThis.recorder.attachWithTab(sessionId, tab)
  record('open', [[startUrl]], '')
  return { ok: true, sessionId }
}

const pauseRecording = (): ApiResult<{ isPaused: boolean }> => {
  if (!isRecording) {
    return { ok: false, error: 'Cannot pause when recording is not active.' }
  }
  isPaused = true
  persistState()
  notifyUiUpdate('pause')
  return { ok: true, isPaused }
}

const resumeRecording = (): ApiResult<{ isPaused: boolean }> => {
  if (!isRecording) {
    return { ok: false, error: 'Cannot resume when recording is not active.' }
  }
  isPaused = false
  clearSavedState()
  notifyUiUpdate('resume')
  return { ok: true, isPaused }
}

const status = (): ApiResult<RecordingStatus> => ({
  ok: true,
  isRecording,
  isPaused,
  sessionId: activeSessionId,
  count: recordedSteps.length,
})

const steps = (): ApiResult<RecordingSnapshot> => ({
  ok: true,
  steps: recordedSteps.slice(),
  functions: functionLibrary.slice(),
  suggestion: suggestions.suggestion,
  history: history.status(),
})

/** The lines and library, as undo and redo see them. */
const editState = (): EditState => ({
  items: recordedSteps.slice(),
  functions: functionLibrary.slice(),
})

const setEditState = (state: EditState) => {
  recordedSteps.length = 0
  recordedSteps.push(...state.items)
  functionLibrary.length = 0
  functionLibrary.push(...state.functions)
}

const resetRecording = () => {
  recordedSteps.length = 0
  functionLibrary.length = 0
  suggestions.reset()
  history.reset()
}

// Clear can be undone, so only the lines go; the history stays
const clear = (): ApiResult => {
  const before = editState()
  recordedSteps.length = 0
  functionLibrary.length = 0
  suggestions.reset()
  const changed = history.record('Clear', before, editState())
  if (changed) persistState()
  else clearSavedState()
  notifyUiUpdate('clear')
  return { ok: true }
}

const undoOrRedo = (direction: 'undo' | 'redo'): ApiResult<RecordingSnapshot> => {
  const next = direction === 'undo' ? history.undo(editState()) : history.redo(editState())
  if (!next) {
    // Nothing to do, or the history was reset because it no longer matched
    syncSessionState()
    notifyUiUpdate(direction)
    return { ok: false, error: `Nothing to ${direction}.` }
  }
  setEditState(next)
  suggestions.afterReplace(recordedSteps, functionLibrary)
  persistState()
  notifyUiUpdate(direction)
  return steps()
}

const CONTEXT_STRING_FIELDS = [
  'fieldName',
  'fieldType',
  'autocomplete',
  'label',
  'step',
  'groupKey',
  'groupLabel',
  'groupKind',
] as const
const CONTEXT_BOOLEAN_FIELDS = ['isFillable', 'isButton', 'submitsForm'] as const

/** Something received from another part of the extension, not yet checked. */
type Received = Record<string, unknown>

const isObject = (value: unknown): value is Received => !!value && typeof value === 'object'

/**
 * Keeps only the known field-context properties recorded by the content
 * script (see content/form-context.ts).
 *
 * @param context the context received with a recorded line
 */
function sanitizeContext(context: unknown): FieldContext | undefined {
  if (!isObject(context)) return undefined
  const sanitized: FieldContext = {}
  CONTEXT_STRING_FIELDS.forEach(field => {
    const value = context[field]
    if (typeof value === 'string' && value) sanitized[field] = value
  })
  CONTEXT_BOOLEAN_FIELDS.forEach(field => {
    const value = context[field]
    if (typeof value === 'boolean') sanitized[field] = value
  })
  return Object.keys(sanitized).length ? sanitized : undefined
}

const sanitizeStep = (step: unknown): RecordedLine | null => {
  if (!isObject(step) || typeof step.command !== 'string') return null
  const sanitized: RecordedLine = {
    command: step.command,
    // Kept as received: the UI only sends back lines it got from here
    target: step.target as Target,
    value: step.value as string,
    insertBeforeLastCommand: step.insertBeforeLastCommand as boolean | undefined,
  }
  const context = sanitizeContext(step.context)
  if (context) sanitized.context = context
  return sanitized
}

const sanitizeParameter = (parameter: unknown): FunctionParameter | null => {
  if (!isObject(parameter) || typeof parameter.name !== 'string') return null
  const sanitized: FunctionParameter = { name: parameter.name }
  if (typeof parameter.type === 'string' && parameter.type) sanitized.type = parameter.type
  return sanitized
}

const sanitizeArguments = (args: unknown): CallArguments => {
  const sanitized: CallArguments = {}
  if (!isObject(args)) return sanitized
  Object.keys(args).forEach(name => {
    const value = args[name]
    if (typeof value === 'string') sanitized[name] = value
  })
  return sanitized
}

const isPresent = <T>(value: T | null): value is T => value !== null

/**
 * Normalizes a recording item: either a recorded line or a call to a
 * function in the library, { type: 'function', id, functionId, collapsed,
 * arguments }.
 *
 * @param item the item received from the UI
 * @returns the sanitized item, or null if it is invalid
 */
const sanitizeItem = (item: unknown): RecordingItem | null => {
  if (!isFunctionItem(item)) return sanitizeStep(item)
  if (typeof item.id !== 'string' || typeof item.functionId !== 'string') return null
  return {
    type: 'function',
    id: item.id,
    functionId: item.functionId,
    collapsed: !!item.collapsed,
    arguments: sanitizeArguments(item.arguments),
  }
}

/**
 * Normalizes a function definition: { id, name, description, parameters,
 * steps }, whose steps may call other functions.
 *
 * @param fn the definition received from the UI
 */
const sanitizeFunction = (fn: unknown): FunctionDefinition | null => {
  if (!isObject(fn) || typeof fn.id !== 'string' || typeof fn.name !== 'string') return null
  return {
    id: fn.id,
    name: fn.name,
    description: typeof fn.description === 'string' ? fn.description : '',
    parameters: (Array.isArray(fn.parameters) ? fn.parameters : [])
      .map(sanitizeParameter)
      .filter(isPresent),
    steps: (Array.isArray(fn.steps) ? fn.steps : []).map(sanitizeItem).filter(isPresent),
  }
}

const replaceSteps = (
  nextSteps: unknown,
  nextFunctions: unknown,
  label = 'Edit'
): ApiResult<RecordingSnapshot> => {
  if (!Array.isArray(nextSteps)) {
    return { ok: false, error: 'Steps payload must be an array.' }
  }
  // Older UIs send function groups that hold their own lines
  const migrated = migrateLegacyFunctions(
    nextSteps,
    Array.isArray(nextFunctions) ? nextFunctions : functionLibrary
  )
  const library = migrated.functions.map(sanitizeFunction).filter(isPresent)
  const before = editState()
  functionLibrary.length = 0
  functionLibrary.push(...library)
  recordedSteps.length = 0
  migrated.items.forEach(item => {
    const sanitized = sanitizeItem(item)
    if (sanitized) recordedSteps.push(sanitized)
  })
  history.record(label, before, editState())
  suggestions.afterReplace(recordedSteps, functionLibrary)
  persistState()
  notifyUiUpdate('replaceSteps')
  return steps()
}

const resolveSuggestion = (id: string, outcome: 'dismissed' | 'accepted'): ApiResult => {
  if (suggestions.resolve(id, outcome)) {
    syncSessionState()
    notifyUiUpdate('suggestion')
  }
  return { ok: true }
}

// === Form commits (TMD-11) ===

// Lets the commit's own click/Enter line arrive before the run is examined
const COMMIT_SETTLE_MS = 300

const onFormCommit = (tabId: number, trigger: CommitTrigger | undefined, groupKey?: string) => {
  stateRestored.then(() => {
    if (!isRecording || isPaused) return
    if (!globalThis.recorder.doesTabBelongToRecording(tabId)) return
    setTimeout(() => {
      if (!isRecording || isPaused) return
      if (suggestions.afterCommit(recordedSteps, functionLibrary, { trigger, groupKey })) {
        syncSessionState()
        notifyUiUpdate('suggestion')
      }
    }, COMMIT_SETTLE_MS)
  })
}

// Registered synchronously so a navigation can wake the background
addMessageListener((rawMessage, sender) => {
  const message = asMessage<ContentMessage>(rawMessage)
  if (!message || !message.formCommit || !sender || !sender.tab || sender.tab.id === undefined) {
    return
  }
  onFormCommit(
    sender.tab.id,
    message.trigger,
    typeof message.groupKey === 'string' ? message.groupKey : undefined
  )
})

// The frame the latest field was filled in. A form inside a frame (e.g. an
// HTML preview) navigates only that frame when submitted. Other frames, such
// as ads, are ignored.
let lastFillFrame: { tabId: number | undefined; frameId: number | undefined } | null = null
addMessageListener((rawMessage, sender) => {
  const message = asMessage<ContentMessage>(rawMessage)
  if (!message || typeof message.command !== 'string' || !sender || !sender.tab) return
  if (message.context && message.context.isFillable === true) {
    lastFillFrame = { tabId: sender.tab.id, frameId: sender.frameId }
  }
})

const onNavigation = (
  details:
    | WebNavigation.OnCommittedDetailsType
    | WebNavigation.OnHistoryStateUpdatedDetailsType
) => {
  if (details.transitionType === 'reload') return
  const isFillFrame =
    lastFillFrame &&
    lastFillFrame.tabId === details.tabId &&
    lastFillFrame.frameId === details.frameId
  if (details.frameId !== 0 && !isFillFrame) return
  onFormCommit(details.tabId, 'navigation')
}
if (browser.webNavigation) {
  browser.webNavigation.onCommitted.addListener(onNavigation)
  browser.webNavigation.onHistoryStateUpdated.addListener(onNavigation)
}

const openUiWindow = async () => {
  if (uiWindowId) {
    try {
      await browser.windows.update(uiWindowId, { focused: true })
      return
    } catch (e) {
      uiWindowId = null
    }
  }
  // Reuse the last size the studio page saved, so the window opens at a size
  // that already fits instead of visibly resizing after it loads
  let saved: { width?: unknown; height?: unknown } | undefined
  try {
    const stored: unknown = (await browser.storage.local.get(UI_WINDOW_SIZE_KEY))[
      UI_WINDOW_SIZE_KEY
    ]
    if (isObject(stored)) saved = stored
  } catch (e) {
    // fall back to the default size
  }
  const win = await browser.windows.create({
    url: browser.runtime.getURL('ui.html'),
    type: 'popup',
    ...windowSizeToOpen(saved),
  })
  uiWindowId = win.id ?? null
  syncSessionState()
}

if (browser.windows.onRemoved && typeof browser.windows.onRemoved.addListener === 'function') {
  browser.windows.onRemoved.addListener(windowId => {
    if (windowId === uiWindowId) {
      uiWindowId = null
      syncSessionState()
    }
  })
}

browser.action.onClicked.addListener(() => {
  openUiWindow()
})

const selectElement = async (sessionId: string, windowName: string) => {
  let tab: string | undefined
  const sessionTabs = windowSession.openedTabIds[sessionId] || {}
  Object.keys(sessionTabs).forEach(tabId => {
    if (sessionTabs[Number(tabId)] === windowName) {
      tab = tabId
    }
  })
  if (!tab) {
    throw new Error(`'${windowName}' does not exists in session '${sessionId}'`)
  }

  return await select(parseInt(tab))
}

addMessageListener(rawMessage => {
  const message = asMessage<StudioRequest>(rawMessage)
  if (!message || !message.tmsStudio) return
  // The UI sends only the requests StudioRequest describes
  return stateRestored.then(() => handleStudioMessage(message as StudioRequest))
})

const handleStudioMessage = (message: StudioRequest): Promise<ApiResult> | undefined => {
  switch (message.tmsStudio) {
    case 'start':
      return startRecording(message.url, message.sessionId, {
        clearSiteData: message.clearSiteData === true,
      }).catch(err => ({
        ok: false,
        error: errorMessage(err),
      }))
    case 'stop':
      return detach()
        .then((): ApiResult => ({ ok: true }))
        .catch(err => ({
          ok: false,
          error: errorMessage(err),
        }))
    case 'pause':
      return Promise.resolve(pauseRecording())
    case 'resume':
      return Promise.resolve(resumeRecording())
    case 'status':
      return Promise.resolve(status())
    case 'steps':
      return Promise.resolve(steps())
    case 'clear':
      return Promise.resolve(clear())
    case 'replaceSteps':
      return Promise.resolve(
        replaceSteps(
          message.steps,
          message.functions,
          typeof message.label === 'string' && message.label ? message.label : undefined
        )
      )
    case 'undo':
    case 'redo':
      return Promise.resolve(undoOrRedo(message.tmsStudio))
    case 'resolveSuggestion':
      return Promise.resolve(resolveSuggestion(message.id, message.outcome))
    case 'clearSiteData':
      return clearSiteData(message.url)
  }
}

const api = {
  start: startRecording,
  stop: () => detach().then((): ApiResult => ({ ok: true })),
  pause: pauseRecording,
  resume: resumeRecording,
  status,
  steps,
  clear,
  clearSiteData,
  replaceSteps,
  undo: () => undoOrRedo('undo'),
  redo: () => undoOrRedo('redo'),
  resolveSuggestion,
}
globalThis.tmsApi = api
