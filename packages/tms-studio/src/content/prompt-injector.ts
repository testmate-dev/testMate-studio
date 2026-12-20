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
// packages/side-recorder/src/content/prompt-injector.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'

/** Records a line from a dialog the page opened. */
export type PromptRecordFunction = (
  command: string,
  target: string,
  value: string,
  insertBeforeLastCommand: boolean,
  frameLocation: string
) => void

/** What prompt.ts posts when the page opened a dialog. */
interface PromptMessage {
  direction?: string
  recordedType?: 'prompt' | 'confirm' | 'alert'
  recordedMessage: string
  recordedResult?: string | boolean | null
  frameLocation: string
}

const elementForInjectingScript = document.createElement('script')
elementForInjectingScript.src = browser.runtime.getURL('/assets/prompt.js')
;(document.head || document.documentElement).appendChild(
  elementForInjectingScript
)

export function attach(record: PromptRecordFunction) {
  window.postMessage(
    {
      direction: 'from-content-script',
      attach: true,
    },
    '*'
  )
  attachPromptRecorder(record)
}

export function detach() {
  window.postMessage(
    {
      direction: 'from-content-script',
      detach: true,
    },
    '*'
  )
}

function attachPromptRecorder(record: PromptRecordFunction) {
  if (window === window.top) {
    window.addEventListener('message', function(event: MessageEvent<PromptMessage | null>) {
      if (
        event.source &&
        (event.source as Window).top == window &&
        event.data &&
        event.data.direction == 'from-page-script'
      ) {
        if (event.data.recordedType) {
          switch (event.data.recordedType) {
            case 'prompt':
              record(
                'assertPrompt',
                event.data.recordedMessage,
                '',
                false,
                event.data.frameLocation
              )
              if (event.data.recordedResult != null) {
                record(
                  'answerPrompt',
                  String(event.data.recordedResult),
                  '',
                  false,
                  event.data.frameLocation
                )
              } else {
                record('dismissPrompt', '', '', false, event.data.frameLocation)
              }
              break
            case 'confirm':
              record(
                'assertConfirmation',
                event.data.recordedMessage,
                '',
                false,
                event.data.frameLocation
              )
              if (event.data.recordedResult == true) {
                record(
                  'acceptConfirmation',
                  '',
                  '',
                  false,
                  event.data.frameLocation
                )
              } else {
                record(
                  'dismissConfirmation',
                  '',
                  '',
                  false,
                  event.data.frameLocation
                )
              }
              break
            case 'alert':
              record(
                'assertAlert',
                event.data.recordedMessage,
                '',
                false,
                event.data.frameLocation
              )
              record('acceptAlert', '', '', false, event.data.frameLocation)
              break
          }
        }
      }
    })
  }
}
