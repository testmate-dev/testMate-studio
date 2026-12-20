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

const api = typeof browser !== 'undefined' ? browser : chrome

export function useRecorderApi() {
  const callBg = async (method, ...args) => {
    try {
      const message = { tmsStudio: method }
      if (method === 'start') {
        message.url = args[0]
        message.sessionId = args[1]
        message.clearSiteData = !!args[2]
      }
      if (method === 'replaceSteps') {
        // Strip Vue reactive proxies: Firefox structured-clones messages and
        // throws DataCloneError on Proxy objects (Chrome JSON-serializes).
        message.steps = JSON.parse(JSON.stringify(args[0]))
        message.functions = JSON.parse(JSON.stringify(args[1] || []))
      }
      if (method === 'resolveSuggestion') {
        message.id = args[0]
        message.outcome = args[1]
      }

      const response = await api.runtime.sendMessage(message)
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
        error: err && err.message ? err.message : String(err),
      }
    }
  }

  const onUpdated = callback => {
    const listener = message => {
      if (!message || message.tmsStudioEvent !== 'updated') return
      callback()
    }
    api.runtime.onMessage.addListener(listener)
    return () => api.runtime.onMessage.removeListener(listener)
  }

  return {
    callBg,
    onUpdated,
  }
}
