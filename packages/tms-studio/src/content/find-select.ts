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
// packages/side-recorder/src/content/find-select.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'
import scrollIntoViewIfNeeded from 'scroll-into-view-if-needed'
import LocatorBuilders from './locator-builders'
import TargetSelector from './target-selector'
import { addMessageListener, asMessage } from '../common/messages'
import type { BackgroundMessage, ContentMessage } from '../common/messages'

/** A request from the page to highlight the element a query finds. */
interface FindRequest {
  direction?: string
  action?: string
  query: string
  id: unknown
}

const locatorBuilders = new LocatorBuilders(window)

window.addEventListener('message', (event: MessageEvent<FindRequest | null>) => {
  if (
    event.data &&
    event.data.direction === 'from-page-script' &&
    event.data.action === 'find'
  ) {
    const { query, id } = event.data
    const element = window.document.querySelector(query)
    if (!element) return
    highlight(element).then(() => {
      ;(event.source as Window | null)?.postMessage(
        {
          id,
          direction: 'from-content-script',
        },
        '*'
      )
    })
  }
})

let targetSelector: TargetSelector | null = null

addMessageListener((rawMessage, _sender, sendResponse) => {
  const message = asMessage<BackgroundMessage>(rawMessage)
  if (message && message.action === 'select') {
    sendResponse(true)
    if (message.selecting) {
      startSelection()
    } else {
      cleanSelection()
    }
  }
})

const attachSelectorRequest: ContentMessage = { attachSelectorRequest: true }
browser.runtime
  .sendMessage(attachSelectorRequest)
  .then(shouldAttach => {
    if (shouldAttach) {
      startSelection()
    }
  })
  .catch(() => {})

function startSelection() {
  targetSelector = new TargetSelector(function (element, win) {
    if (element && win) {
      const target = locatorBuilders.buildAll(element)
      if (target != null && target instanceof Array) {
        if (target) {
          const message: ContentMessage = {
            action: 'select',
            selectTarget: true,
            target,
          }
          browser.runtime.sendMessage(message)
        }
      }
    }
    targetSelector = null
  })
}

function cleanSelection() {
  if (targetSelector) targetSelector.cleanup()
  targetSelector = null
}

function highlight(element: Element) {
  return new Promise<void>(res => {
    const elementForInjectingStyle = document.createElement('link')
    elementForInjectingStyle.rel = 'stylesheet'
    elementForInjectingStyle.href = browser.runtime.getURL(
      '/assets/highlight.css'
    )
    ;(document.head || document.documentElement).appendChild(
      elementForInjectingStyle
    )
    const highlightElement = document.createElement('div')
    highlightElement.id = 'selenium-highlight'
    document.body.appendChild(highlightElement)
    const bodyRects = document.documentElement.getBoundingClientRect()
    const elementRects = element.getBoundingClientRect()
    highlightElement.style.left = Math.trunc(elementRects.left - bodyRects.left) + 'px'
    highlightElement.style.top = Math.trunc(elementRects.top - bodyRects.top) + 'px'
    highlightElement.style.width = Math.trunc(elementRects.width) + 'px'
    highlightElement.style.height = Math.trunc(elementRects.height) + 'px'
    highlightElement.style.position = 'absolute'
    highlightElement.style.zIndex = '100'
    highlightElement.style.display = 'block'
    highlightElement.style.pointerEvents = 'none'
    // What the old `centerIfNeeded` option did: scroll-into-view-if-needed v2
    // ignores it and uses these defaults
    scrollIntoViewIfNeeded(highlightElement, {
      scrollMode: 'always',
      block: 'center',
      inline: 'nearest',
    })
    highlightElement.className = 'active-selenium-highlight'
    setTimeout(() => {
      document.body.removeChild(highlightElement)
      elementForInjectingStyle.remove()
      res()
    }, 500)
  })
}
