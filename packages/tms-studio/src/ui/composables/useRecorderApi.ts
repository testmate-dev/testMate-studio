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

import type { Browser } from 'webextension-polyfill'
import type {
  RecordingSnapshot,
  RecordingStatus,
  StudioEvent,
  StudioRequest,
} from '../../common/messages'
import type { ApiResult, FunctionDefinition, RecordingItem } from '../../common/types'

// The page uses the browser's own API: `browser` in Firefox, `chrome` in
// Chromium, whose MV3 API also returns promises
const scope = globalThis as unknown as { browser?: Browser; chrome?: Browser }
export const extensionApi = (scope.browser ?? scope.chrome) as Browser

/** The arguments of each background method. */
interface StudioArguments {
  start: [url: string, sessionId?: string, clearSiteData?: boolean]
  stop: []
  pause: []
  resume: []
  status: []
  steps: []
  clear: []
  replaceSteps: [steps: RecordingItem[], functions?: FunctionDefinition[], label?: string]
  undo: []
  redo: []
  resolveSuggestion: [id: string, outcome: 'dismissed' | 'accepted']
}

/** What each background method answers. */
interface StudioResults {
  start: ApiResult<{ sessionId: string }>
  stop: ApiResult
  pause: ApiResult<{ isPaused: boolean }>
  resume: ApiResult<{ isPaused: boolean }>
  status: ApiResult<RecordingStatus>
  steps: ApiResult<RecordingSnapshot>
  clear: ApiResult
  replaceSteps: ApiResult<RecordingSnapshot>
  undo: ApiResult<RecordingSnapshot>
  redo: ApiResult<RecordingSnapshot>
  resolveSuggestion: ApiResult
}

export type StudioMethod = keyof StudioArguments

/** Builds the request message for a method and its arguments. */
function requestFor<M extends StudioMethod>(method: M, args: StudioArguments[M]): StudioRequest {
  const call = { method, args } as { [K in StudioMethod]: { method: K; args: StudioArguments[K] } }[StudioMethod]
  switch (call.method) {
    case 'start':
      return {
        tmsStudio: 'start',
        url: call.args[0],
        sessionId: call.args[1],
        clearSiteData: !!call.args[2],
      }
    case 'replaceSteps':
      // Strip Vue reactive proxies: Firefox structured-clones messages and
      // throws DataCloneError on Proxy objects (Chrome JSON-serializes).
      return {
        tmsStudio: 'replaceSteps',
        steps: JSON.parse(JSON.stringify(call.args[0])),
        functions: JSON.parse(JSON.stringify(call.args[1] || [])),
        label: call.args[2],
      }
    case 'resolveSuggestion':
      return { tmsStudio: 'resolveSuggestion', id: call.args[0], outcome: call.args[1] }
    default:
      return { tmsStudio: call.method }
  }
}

export function useRecorderApi() {
  const callBg = async <M extends StudioMethod>(
    method: M,
    ...args: StudioArguments[M]
  ): Promise<StudioResults[M]> => {
    try {
      const message = requestFor(method, args)

      const response = (await extensionApi.runtime.sendMessage(message)) as
        | StudioResults[M]
        | null
        | undefined
      if (response && response.ok !== false) {
        return response
      }

      return {
        ok: false,
        error:
          (response && response.error) ||
          'Background unavailable. Reload extension and try again.',
      }
    } catch (err) {
      return {
        ok: false,
        error: err && (err as Error).message ? (err as Error).message : String(err),
      }
    }
  }

  const onUpdated = (callback: () => void) => {
    const listener = (message: unknown) => {
      if (!message || (message as Partial<StudioEvent>).tmsStudioEvent !== 'updated') return
      callback()
    }
    extensionApi.runtime.onMessage.addListener(listener)
    return () => extensionApi.runtime.onMessage.removeListener(listener)
  }

  return {
    callBg,
    onUpdated,
  }
}
