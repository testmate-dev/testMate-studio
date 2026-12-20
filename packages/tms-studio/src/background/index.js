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
import BackgroundRecorder from './recorder'
import WindowSession from './window-session'
import { select, cancelSelect } from './select'
import SuggestionEngine from './suggestion-engine'
import { isFunctionItem, migrateLegacyFunctions } from '../common/function-model'
import { UI_WINDOW_SIZE_KEY, windowSizeToOpen } from '../common/ui-window'

const STORAGE_KEY = 'tms:studioState'

let socket = null
let socketListenersReady = false
const windowSession = new WindowSession()
const recordedSteps = []
// The recording's function library (definitions that recorded items call)
const functionLibrary = []
const suggestions = new SuggestionEngine()
let activeSessionId = null
let isRecording = false
let isPaused = false
let uiWindowId = null

function getSocket() {
  if (!socket) {
    // WebSocket only: the default polling transport falls back to JSONP,
    // which needs `document` and breaks in Chrome's MV3 service worker.
    socket = eio(globalThis.socketUrl || 'ws://localhost:4445', {
      transports: ['websocket'],
    })
  }
  if (!socketListenersReady) {
    socketListenersReady = true
    socket.on('open', () => {
      socket.on('message', data => {
        const { type, payload } = JSON.parse(data)
        if (type === 'attach') {
          attach(payload)
        } else if (type === 'detach') {
          detach()
        } else if (type === 'select') {
          selectElement(payload.sessionId, payload.windowName)
            .then(result => {
              return socket.send(
                JSON.stringify({
                  type: 'select',
                  payload: {
                    result,
                  },
                })
              )
            })
            .catch(error => {
              return socket.send(
                JSON.stringify({
                  type: 'select',
                  payload: {
                    error: true,
                    message: error.message,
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
  return socket
}

// === State Persistence ===

const snapshotState = () => ({
  recordedSteps: recordedSteps.slice(),
  functions: functionLibrary.slice(),
  suggestions: suggestions.serialize(),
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
 * @returns {Promise<{saved: Object, fromSession: boolean}>} the saved state
 * and whether it came from session storage (i.e. the browser has not
 * restarted since it was saved)
 */
async function readSavedState() {
  try {
    const sessionResult = await browser.storage.session.get(STORAGE_KEY)
    if (sessionResult[STORAGE_KEY]) {
      return { saved: sessionResult[STORAGE_KEY], fromSession: true }
    }
  } catch (e) {
    // fall through to local storage
  }
  const localResult = await browser.storage.local.get(STORAGE_KEY)
  const saved = localResult[STORAGE_KEY]
  if (saved) await browser.storage.local.remove(STORAGE_KEY)
  return { saved, fromSession: false }
}

async function restoreState() {
  try {
    const { saved, fromSession } = await readSavedState()
    if (!saved || !Array.isArray(saved.recordedSteps)) return

    // Steps recorded while restore was in flight came after the saved ones
    const migrated = migrateLegacyFunctions(
      saved.recordedSteps,
      Array.isArray(saved.functions) ? saved.functions : []
    )
    recordedSteps.unshift(...migrated.items)
    functionLibrary.unshift(...migrated.functions)
    suggestions.restore(saved.suggestions)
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

const notifyUiUpdate = reason => {
  browser.runtime
    .sendMessage({
      tmsStudioEvent: 'updated',
      reason,
    })
    .catch(() => {})
}

const record = (command, target, value, insertBeforeLastCommand, context) => {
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
  recordedSteps.push(
    sanitizedContext ? { ...payload.payload, context: sanitizedContext } : payload.payload
  )
  suggestions.afterRecord(recordedSteps, functionLibrary)
  syncSessionState()
  notifyUiUpdate('record')
  if (getSocket() && getSocket().readyState === 'open') {
    return getSocket().send(JSON.stringify(payload))
  }
}

const recordOpensWindow = windowHandleName => {
  const payload = {
    type: 'recordOpensWindow',
    payload: {
      windowHandleName,
    },
  }
  if (getSocket() && getSocket().readyState === 'open') {
    return getSocket().send(JSON.stringify(payload))
  }
}

const hasRecorded = () => globalThis.hasRecorded

globalThis.recorder = new BackgroundRecorder(
  windowSession,
  record,
  recordOpensWindow,
  hasRecorded
)
globalThis.recorder.waitUntilRestored(stateRestored)

const attach = ({ sessionId, hasRecorded: hasRecordedFlag = false }) => {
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

const normalizeUrl = rawUrl => {
  if (!rawUrl || !rawUrl.trim()) return 'about:blank'
  const trimmed = rawUrl.trim()
  if (/^https?:\/\//i.test(trimmed) || /^about:/i.test(trimmed)) {
    return trimmed
  }
  return `https://${trimmed}`
}

const clearSiteData = async rawUrl => {
  if (!browser.browsingData || typeof browser.browsingData.remove !== 'function') {
    return { ok: false, error: 'browsingData API is unavailable.' }
  }

  const normalizedUrl = normalizeUrl(rawUrl)
  let hostname
  let origin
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

    const hostnameCandidates = new Set()
    const addHostname = value => {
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
      await browser.browsingData.remove(
        {
          since: 0,
          origins: Array.from(originCandidates),
        },
        dataToRemove
      )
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
      error: error && error.message ? error.message : String(error),
    }
  }
}

const waitForTabReady = tabId =>
  new Promise(resolve => {
    let done = false
    const timeout = setTimeout(() => {
      if (done) return
      done = true
      browser.tabs.onUpdated.removeListener(listener)
      resolve()
    }, 5000)
    const listener = (updatedTabId, changeInfo) => {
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

const startRecording = async (url, sessionIdOverride, options = {}) => {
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

  const createOptions = {
    url: startUrl,
    type: 'normal',
    focused: true,
    state: 'maximized',
  }
  const win = await browser.windows.create(createOptions)
  const tabs = await browser.tabs.query({
    windowId: win.id,
    active: true,
  })
  const tab = tabs[0]
  if (!tab) {
    return { ok: false, error: 'No active tab found in new window.' }
  }

  await waitForTabReady(tab.id)

  if (options.clearSiteData === true) {
    const liveTab = await browser.tabs.get(tab.id)
    const finalUrl = liveTab && liveTab.url ? liveTab.url : startUrl
    let finalHostname;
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

      await browser.tabs.reload(tab.id, {
        bypassCache: true,
      })
      await waitForTabReady(tab.id)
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

const pauseRecording = () => {
  if (!isRecording) {
    return { ok: false, error: 'Cannot pause when recording is not active.' }
  }
  isPaused = true
  persistState()
  notifyUiUpdate('pause')
  return { ok: true, isPaused }
}

const resumeRecording = () => {
  if (!isRecording) {
    return { ok: false, error: 'Cannot resume when recording is not active.' }
  }
  isPaused = false
  clearSavedState()
  notifyUiUpdate('resume')
  return { ok: true, isPaused }
}

const status = () => ({
  ok: true,
  isRecording,
  isPaused,
  sessionId: activeSessionId,
  count: recordedSteps.length,
})

const steps = () => ({
  ok: true,
  steps: recordedSteps.slice(),
  functions: functionLibrary.slice(),
  suggestion: suggestions.suggestion,
})

const resetRecording = () => {
  recordedSteps.length = 0
  functionLibrary.length = 0
  suggestions.reset()
}

const clear = () => {
  resetRecording()
  clearSavedState()
  notifyUiUpdate('clear')
  return { ok: true }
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
]

/**
 * Keeps only the known field-context properties recorded by the content
 * script (see content/form-context.js).
 *
 * @param context the context received with a recorded line
 * @returns {Object|undefined}
 */
function sanitizeContext(context) {
  if (!context || typeof context !== 'object') return undefined
  const sanitized = {}
  CONTEXT_STRING_FIELDS.forEach(field => {
    if (typeof context[field] === 'string' && context[field]) sanitized[field] = context[field]
  })
  ;['isFillable', 'isButton', 'submitsForm'].forEach(field => {
    if (typeof context[field] === 'boolean') sanitized[field] = context[field]
  })
  return Object.keys(sanitized).length ? sanitized : undefined
}

const sanitizeStep = step => {
  if (!step || typeof step.command !== 'string') return null
  const sanitized = {
    command: step.command,
    target: step.target,
    value: step.value,
    insertBeforeLastCommand: step.insertBeforeLastCommand,
  }
  const context = sanitizeContext(step.context)
  if (context) sanitized.context = context
  return sanitized
}

const sanitizeParameter = parameter => {
  if (!parameter || typeof parameter.name !== 'string') return null
  const sanitized = { name: parameter.name }
  if (typeof parameter.type === 'string' && parameter.type) sanitized.type = parameter.type
  return sanitized
}

const sanitizeArguments = args => {
  const sanitized = {}
  if (!args || typeof args !== 'object') return sanitized
  Object.keys(args).forEach(name => {
    if (typeof args[name] === 'string') sanitized[name] = args[name]
  })
  return sanitized
}

/**
 * Normalizes a recording item: either a recorded line or a call to a
 * function in the library, { type: 'function', id, functionId, collapsed,
 * arguments }.
 *
 * @param item the item received from the UI
 * @returns {Object|null} the sanitized item, or null if it is invalid
 */
const sanitizeItem = item => {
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
 * @returns {Object|null}
 */
const sanitizeFunction = fn => {
  if (!fn || typeof fn.id !== 'string' || typeof fn.name !== 'string') return null
  return {
    id: fn.id,
    name: fn.name,
    description: typeof fn.description === 'string' ? fn.description : '',
    parameters: (Array.isArray(fn.parameters) ? fn.parameters : [])
      .map(sanitizeParameter)
      .filter(Boolean),
    steps: (Array.isArray(fn.steps) ? fn.steps : []).map(sanitizeItem).filter(Boolean),
  }
}

const replaceSteps = (nextSteps, nextFunctions) => {
  if (!Array.isArray(nextSteps)) {
    return { ok: false, error: 'Steps payload must be an array.' }
  }
  // Older UIs send function groups that hold their own lines
  const migrated = migrateLegacyFunctions(
    nextSteps,
    Array.isArray(nextFunctions) ? nextFunctions : functionLibrary
  )
  const library = migrated.functions.map(sanitizeFunction).filter(Boolean)
  functionLibrary.length = 0
  functionLibrary.push(...library)
  recordedSteps.length = 0
  migrated.items.forEach(item => {
    const sanitized = sanitizeItem(item)
    if (sanitized) recordedSteps.push(sanitized)
  })
  suggestions.afterReplace(recordedSteps, functionLibrary)
  persistState()
  notifyUiUpdate('replaceSteps')
  return { ok: true, ...steps() }
}

const resolveSuggestion = (id, outcome) => {
  if (suggestions.resolve(id, outcome)) {
    syncSessionState()
    notifyUiUpdate('suggestion')
  }
  return { ok: true }
}

// === Form commits (TMD-11) ===

// Lets the commit's own click/Enter line arrive before the run is examined
const COMMIT_SETTLE_MS = 300

const onFormCommit = (tabId, trigger, groupKey) => {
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
browser.runtime.onMessage.addListener((message, sender) => {
  if (!message || !message.formCommit || !sender || !sender.tab) return
  onFormCommit(
    sender.tab.id,
    message.trigger,
    typeof message.groupKey === 'string' ? message.groupKey : undefined
  )
})

// The frame the latest field was filled in. A form inside a frame (e.g. an
// HTML preview) navigates only that frame when submitted. Other frames, such
// as ads, are ignored.
let lastFillFrame = null
browser.runtime.onMessage.addListener((message, sender) => {
  if (!message || typeof message.command !== 'string' || !sender || !sender.tab) return
  if (message.context && message.context.isFillable === true) {
    lastFillFrame = { tabId: sender.tab.id, frameId: sender.frameId }
  }
})

const onNavigation = details => {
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
  let saved
  try {
    saved = (await browser.storage.local.get(UI_WINDOW_SIZE_KEY))[UI_WINDOW_SIZE_KEY]
  } catch (e) {
    // fall back to the default size
  }
  const win = await browser.windows.create({
    url: browser.runtime.getURL('ui.html'),
    type: 'popup',
    ...windowSizeToOpen(saved),
  })
  uiWindowId = win.id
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

const selectElement = async (sessionId, windowName) => {
  let tab
  Object.keys(windowSession.openedTabIds[sessionId]).forEach(tabId => {
    if (windowSession.openedTabIds[sessionId][tabId] === windowName) {
      tab = tabId
    }
  })
  if (!tab) {
    throw new Error(`'${windowName}' does not exists in session '${sessionId}'`)
  }

  return await select(parseInt(tab))
}

browser.runtime.onMessage.addListener(message => {
  if (!message || !message.tmsStudio) return
  return stateRestored.then(() => handleStudioMessage(message))
})

const handleStudioMessage = message => {
  if (message.tmsStudio === 'start') {
    return startRecording(message.url, message.sessionId, {
      clearSiteData: message.clearSiteData === true,
    }).catch(err => ({
      ok: false,
      error: err && err.message ? err.message : String(err),
    }))
  }
  if (message.tmsStudio === 'stop') {
    return detach().then(() => ({ ok: true })).catch(err => ({
      ok: false,
      error: err && err.message ? err.message : String(err),
    }))
  }
  if (message.tmsStudio === 'pause') {
    return Promise.resolve(pauseRecording())
  }
  if (message.tmsStudio === 'resume') {
    return Promise.resolve(resumeRecording())
  }
  if (message.tmsStudio === 'status') {
    return Promise.resolve(status())
  }
  if (message.tmsStudio === 'steps') {
    return Promise.resolve(steps())
  }
  if (message.tmsStudio === 'clear') {
    return Promise.resolve(clear())
  }
  if (message.tmsStudio === 'replaceSteps') {
    return Promise.resolve(replaceSteps(message.steps, message.functions))
  }
  if (message.tmsStudio === 'resolveSuggestion') {
    return Promise.resolve(resolveSuggestion(message.id, message.outcome))
  }
  if (message.tmsStudio === 'clearSiteData') {
    return clearSiteData(message.url)
  }
}

globalThis.tmsApi = {
  start: startRecording,
  stop: () => detach().then(() => ({ ok: true })),
  pause: pauseRecording,
  resume: resumeRecording,
  status,
  steps,
  clear,
  clearSiteData,
  replaceSteps,
  resolveSuggestion,
}
