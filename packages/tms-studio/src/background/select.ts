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
// packages/side-recorder/src/background/select.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'
import { addMessageListener, asMessage } from '../common/messages'
import type { BackgroundMessage, ContentMessage } from '../common/messages'
import type { Target } from '../common/types'

interface Selection {
  tabId: number
  res: (target: Target | undefined) => void
  rej: (error: Error) => void
}

let selecting: Selection | null = null

export function select(tabId: number): Promise<Target | undefined> {
  return new Promise<Target | undefined>((res, rej) => {
    ;(async () => {
      if (selecting) {
        await disableSelect()
        selecting.rej(new Error('Different call for selection sent'))
        // eslint-disable-next-line require-atomic-updates
        selecting = null
      }
      const message: BackgroundMessage = { action: 'select', selecting: true }
      await browser.tabs.sendMessage(tabId, message)
      // eslint-disable-next-line require-atomic-updates
      selecting = {
        tabId,
        res,
        rej,
      }
    })()
  })
}

export async function cancelSelect() {
  if (selecting) {
    await disableSelect()
    // eslint-disable-next-line require-atomic-updates
    selecting = null
  }
}

async function disableSelect() {
  if (!selecting) return
  const message: BackgroundMessage = { action: 'select', selecting: false }
  await browser.tabs
    .sendMessage(selecting.tabId, message)
    .catch(() => {})
}

addMessageListener((rawMessage, sender, sendResponse) => {
  const message = asMessage<ContentMessage>(rawMessage)
  if (!message) return
  if (selecting && message.action === 'select') {
    const current = selecting
    disableSelect().then(() => {
      if (message.selectTarget) {
        current.res(message.target)
      } else {
        current.rej(new Error('Locator selection cancelled'))
      }

      selecting = null
      sendResponse(true)
    })
    return true
  } else if (selecting && message.attachSelectorRequest) {
    if (sender.tab && sender.tab.id === selecting.tabId) {
      sendResponse({ shouldAttach: true })
    } else {
      sendResponse({ shouldAttach: false })
    }
  }
})
