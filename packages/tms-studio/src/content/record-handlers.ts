/* eslint no-unused-vars: off, no-useless-escape: off */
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
// packages/side-recorder/src/content/record-handlers.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'
import LocatorBuilders from './locator-builders'
import { isTest } from './utils'
import type Recorder from './recorder'
import type { ContentMessage } from '../common/messages'

/** Handles a DOM event while recording, with the recorder as `this`. */
export type RecordEventHandler = (this: Recorder, event: Event) => void

/** [handler name, DOM event name, handler, listen in the capture phase] */
export type HandlerEntry = [
  handlerName: string,
  eventName: string,
  handler: RecordEventHandler,
  capture?: boolean,
]

/** [observer name, callback with the recorder as `this`, what to observe] */
export type ObserverEntry = [
  observerName: string,
  callback: (this: Recorder, mutations: MutationRecord[]) => void,
  config: MutationObserverInit,
]

/**
 * A form field, as the handlers read it: they check the tag name before
 * using input or select properties.
 */
type Field = HTMLInputElement & {
  multiple?: boolean
  options?: HTMLOptionsCollection
  selectedIndex?: number
}

/** An option, remembering whether it was selected before a change. */
type TrackedOption = HTMLOptionElement & { _wasSelected?: boolean | null }

const locatorBuilders = new LocatorBuilders(window)
export const handlers: HandlerEntry[] = []
export const observers: ObserverEntry[] = []

/** The element an event happened on. */
const targetOf = (event: Event) => event.target as Field

/** Registers an event handler; each handler knows its own event type. */
function addHandler<E extends Event>(
  handlerName: string,
  eventName: string,
  handler: (this: Recorder, event: E) => void,
  capture?: boolean
) {
  const entry: HandlerEntry = [handlerName, eventName, handler as RecordEventHandler]
  if (capture !== undefined) entry.push(capture)
  handlers.push(entry)
}

function eventIsTrusted(event: Event) {
  return isTest ? true : event.isTrusted
}

addHandler('type', 'change', function (event: Event) {
  const target = targetOf(event)
  // © Chen-Chieh Ping, SideeX Team
  if (
    target.tagName &&
    !this.recordingState.preventType &&
    this.recordingState.typeLock == 0 &&
    (this.recordingState.typeLock = 1)
  ) {
    // END
    let tagName = target.tagName.toLowerCase()
    let type = target.type
    if ('input' == tagName && this.inputTypes.indexOf(type) >= 0) {
      if (target.value.length > 0) {
        this.record('type', locatorBuilders.buildAll(target), target.value)

        // © Chen-Chieh Ping, SideeX Team
        if (this.recordingState.enterTarget != null) {
          this.record(
            'sendKeys',
            locatorBuilders.buildAll(this.recordingState.enterTarget),
            '${KEY_ENTER}'
          )
          this.recordingState.enterTarget = null
        }
        // END
      } else {
        this.record('type', locatorBuilders.buildAll(target), target.value)
      }
    } else if ('textarea' == tagName) {
      this.record('type', locatorBuilders.buildAll(target), target.value)
    }
  }
  this.recordingState.typeLock = 0
})

addHandler('type', 'input', function (event: Event) {
  this.recordingState.typeTarget = targetOf(event)
})

// © Jie-Lin You, SideeX Team
addHandler(
  'clickAt',
  'click',
  function (event: MouseEvent) {
    if (event.button == 0 && !this.recordingState.preventClick && eventIsTrusted(event)) {
      if (!this.recordingState.preventClickTwice) {
        this.record('click', locatorBuilders.buildAll(targetOf(event)), '')
        this.recordingState.preventClickTwice = true
      }
      setTimeout(() => {
        this.recordingState.preventClickTwice = false
      }, 30)
    }
  },
  true
)
// END

// © Chen-Chieh Ping, SideeX Team
addHandler(
  'doubleClickAt',
  'dblclick',
  function (event: MouseEvent) {
    this.record('doubleClick', locatorBuilders.buildAll(targetOf(event)), '')
  },
  true
)
// END

addHandler(
  'sendKeys',
  'keydown',
  function (event: KeyboardEvent) {
    const target = targetOf(event)
    const state = this.recordingState
    if (target.tagName) {
      let key = event.keyCode
      let tagName = target.tagName.toLowerCase()
      let type = target.type
      if (tagName == 'input' && this.inputTypes.indexOf(type) >= 0) {
        if (key == 13) {
          const enterTarget = target
          state.enterTarget = enterTarget
          state.enterValue = enterTarget.value
          if (state.tempValue == enterTarget.value && state.tabCheck == enterTarget) {
            this.record('sendKeys', locatorBuilders.buildAll(enterTarget), '${KEY_ENTER}')
            state.enterTarget = null
            state.preventType = true
          } else if (state.focusValue == state.enterValue) {
            this.record('sendKeys', locatorBuilders.buildAll(enterTarget), '${KEY_ENTER}')
            state.enterTarget = null
          }
          const typeTarget = state.typeTarget
          if (
            typeTarget &&
            typeTarget.tagName &&
            !state.preventType &&
            (state.typeLock = 1)
          ) {
            // END
            tagName = typeTarget.tagName.toLowerCase()
            type = typeTarget.type
            if ('input' == tagName && this.inputTypes.indexOf(type) >= 0) {
              if (typeTarget.value.length > 0) {
                this.record('type', locatorBuilders.buildAll(typeTarget), typeTarget.value)

                // © Chen-Chieh Ping, SideeX Team
                if (state.enterTarget != null) {
                  this.record(
                    'sendKeys',
                    locatorBuilders.buildAll(state.enterTarget),
                    '${KEY_ENTER}'
                  )
                  state.enterTarget = null
                }
                // END
              } else {
                this.record('type', locatorBuilders.buildAll(typeTarget), typeTarget.value)
              }
            } else if ('textarea' == tagName) {
              this.record('type', locatorBuilders.buildAll(typeTarget), typeTarget.value)
            }
          }
          state.preventClick = true
          setTimeout(() => {
            state.preventClick = false
          }, 500)
          setTimeout(() => {
            if (state.enterValue != target.value) state.enterTarget = null
          }, 50)
        }

        let tempbool = false
        if ((key == 38 || key == 40) && target.value != '') {
          if (state.focusTarget != null && state.focusTarget.value != state.tempValue) {
            tempbool = true
            state.tempValue = state.focusTarget.value
          }
          if (tempbool) {
            this.record('type', locatorBuilders.buildAll(target), state.tempValue ?? '')
          }

          setTimeout(() => {
            // Throws when focus has moved on, as before: the update is skipped
            state.tempValue = (state.focusTarget as Field).value
          }, 250)

          if (key == 38) this.record('sendKeys', locatorBuilders.buildAll(target), '${KEY_UP}')
          else this.record('sendKeys', locatorBuilders.buildAll(target), '${KEY_DOWN}')
          state.tabCheck = target
        }
        if (key == 9) {
          if (state.tabCheck == target) {
            this.record('sendKeys', locatorBuilders.buildAll(target), '${KEY_TAB}')
            state.preventType = true
          }
        }
      }
    }
  },
  true
)
// END

let mousedown: MouseEvent | undefined
let mouseup: ReturnType<typeof setTimeout> | undefined
let selectMouseup: ReturnType<typeof setTimeout> | undefined
let selectMousedown: MouseEvent | undefined
let mouseoverQ: MouseEvent[] | undefined
let clickLocator: undefined
// © Shuo-Heng Shih, SideeX Team
addHandler(
  'dragAndDrop',
  'mousedown',
  function (event: MouseEvent) {
    if (
      event.clientX < window.document.documentElement.clientWidth &&
      event.clientY < window.document.documentElement.clientHeight
    ) {
      mousedown = event
      mouseup = setTimeout(() => {
        mousedown = undefined
      }, 200)

      selectMouseup = setTimeout(() => {
        selectMousedown = event
      }, 200)
    }
    mouseoverQ = []

    const target = targetOf(event)
    if (target.nodeName) {
      let tagName = target.nodeName.toLowerCase()
      if ('option' == tagName) {
        let parent = target.parentNode as Field | null
        if (parent && parent.multiple && parent.options) {
          let options = parent.options
          for (let i = 0; i < options.length; i++) {
            const option = options[i] as TrackedOption
            option._wasSelected = option.selected
          }
        }
      }
    }
  },
  true
)
// END

// © Shuo-Heng Shih, SideeX Team
addHandler(
  'dragAndDrop',
  'mouseup',
  function (event: MouseEvent) {
    function getSelectionText() {
      let text = ''
      let activeEl = window.document.activeElement as Field | null
      let activeElTagName = activeEl ? activeEl.tagName.toLowerCase() : null
      if (activeEl && (activeElTagName == 'textarea' || activeElTagName == 'input')) {
        text = activeEl.value.slice(
          activeEl.selectionStart ?? undefined,
          activeEl.selectionEnd ?? undefined
        )
      } else if (window.getSelection) {
        text = window.getSelection()?.toString() ?? ''
      }
      return text.trim()
    }
    const eventTarget = targetOf(event)
    clearTimeout(selectMouseup)
    if (selectMousedown) {
      let x = event.clientX - selectMousedown.clientX
      let y = event.clientY - selectMousedown.clientY

      if (
        selectMousedown &&
        event.button === 0 &&
        x + y &&
        event.clientX < window.document.documentElement.clientWidth &&
        event.clientY < window.document.documentElement.clientHeight &&
        getSelectionText() === ''
      ) {
        const sourceTarget = targetOf(selectMousedown)
        let sourceRelateX =
          selectMousedown.pageX - sourceTarget.getBoundingClientRect().left - window.scrollX
        let sourceRelateY =
          selectMousedown.pageY - sourceTarget.getBoundingClientRect().top - window.scrollY
        let targetRelateX, targetRelateY
        const queue = mouseoverQ || []
        if (
          !!queue.length &&
          queue[1].relatedTarget == queue[0].target &&
          queue[0].target == event.target
        ) {
          const overTarget = targetOf(queue[1])
          targetRelateX = event.pageX - overTarget.getBoundingClientRect().left - window.scrollX
          targetRelateY = event.pageY - overTarget.getBoundingClientRect().top - window.scrollY
          this.record(
            'mouseDownAt',
            locatorBuilders.buildAll(sourceTarget),
            sourceRelateX + ',' + sourceRelateY
          )
          this.record(
            'mouseMoveAt',
            locatorBuilders.buildAll(overTarget),
            targetRelateX + ',' + targetRelateY
          )
          this.record(
            'mouseUpAt',
            locatorBuilders.buildAll(overTarget),
            targetRelateX + ',' + targetRelateY
          )
        } else {
          targetRelateX = event.pageX - eventTarget.getBoundingClientRect().left - window.scrollX
          targetRelateY = event.pageY - eventTarget.getBoundingClientRect().top - window.scrollY
          this.record(
            'mouseDownAt',
            locatorBuilders.buildAll(eventTarget),
            targetRelateX + ',' + targetRelateY
          )
          this.record(
            'mouseMoveAt',
            locatorBuilders.buildAll(eventTarget),
            targetRelateX + ',' + targetRelateY
          )
          this.record(
            'mouseUpAt',
            locatorBuilders.buildAll(eventTarget),
            targetRelateX + ',' + targetRelateY
          )
        }
      }
    } else {
      clickLocator = undefined
      mouseup = undefined
      // Throws without a mousedown (e.g. it was outside the page), as before:
      // nothing is recorded
      const down = mousedown as MouseEvent
      let x = event.clientX - down.clientX
      let y = event.clientY - down.clientY

      if (mousedown && mousedown.target !== event.target && !(x + y)) {
        this.record('mouseDown', locatorBuilders.buildAll(targetOf(mousedown)), '')
        this.record('mouseUp', locatorBuilders.buildAll(eventTarget), '')
      } else if (mousedown && mousedown.target === event.target) {
        let target = locatorBuilders.buildAll(targetOf(mousedown))
        // setTimeout(function() {
        //     if (!self.clickLocator)
        //         this.record("click", target, '');
        // }.bind(this), 100);
      }
    }
    mousedown = undefined
    selectMousedown = undefined
    mouseoverQ = undefined
  },
  true
)
// END

let dropLocator: ReturnType<typeof setTimeout> | undefined
let dragstartLocator: DragEvent | undefined
// © Shuo-Heng Shih, SideeX Team
addHandler(
  'dragAndDropToObject',
  'dragstart',
  function (event: DragEvent) {
    dropLocator = setTimeout(() => {
      dragstartLocator = event
    }, 200)
  },
  true
)
// END

// © Shuo-Heng Shih, SideeX Team
addHandler(
  'dragAndDropToObject',
  'drop',
  function (event: DragEvent) {
    clearTimeout(dropLocator)
    if (dragstartLocator && event.button == 0 && dragstartLocator.target !== event.target) {
      //value no option
      this.record(
        'dragAndDropToObject',
        locatorBuilders.buildAll(targetOf(dragstartLocator)),
        // The drop target's locators, as Selenium IDE records them
        locatorBuilders.buildAll(targetOf(event)) as unknown as string
      )
    }
    dragstartLocator = undefined
    selectMousedown = undefined
  },
  true
)
// END

// © Shuo-Heng Shih, SideeX Team
let prevTimeOut: ReturnType<typeof setTimeout> | undefined,
  scrollDetector: EventTarget | null | undefined
addHandler(
  'runScript',
  'scroll',
  function (event: Event) {
    if (pageLoaded === true) {
      // Baseline element count once per scroll burst, not per scroll event
      if (!scrollDetector) {
        nowNode = window.document.documentElement.getElementsByTagName('*').length
      }
      scrollDetector = event.target
      clearTimeout(prevTimeOut)
      prevTimeOut = setTimeout(() => {
        scrollDetector = undefined
      }, 500)
    }
  },
  true
)
// END

// © Shuo-Heng Shih, SideeX Team
let nowNode = 0,
  mouseoverLocator: undefined,
  nodeInsertedLocator: Element | undefined
addHandler(
  'mouseOver',
  'mouseover',
  function (event: MouseEvent) {
    if (pageLoaded === true) {
      let clickable = findClickableElement(targetOf(event))
      if (clickable) {
        // Counting every element is O(page size); only do it when the count
        // will be compared, not on every mouseover
        nowNode = window.document.documentElement.getElementsByTagName('*').length
        // Locators are built only if the hover gets recorded (it made new
        // nodes appear); building them on every mouseover blocked large pages
        nodeInsertedLocator = targetOf(event)
        setTimeout(() => {
          nodeInsertedLocator = undefined
        }, 500)
      }
      //drop target overlapping
      if (mouseoverQ) {
        //mouse keep down
        if (mouseoverQ.length >= 3) mouseoverQ.shift()
        mouseoverQ.push(event)
      }
    }
  },
  true
)
// END

let mouseoutLocator: Element | undefined = undefined
// © Shuo-Heng Shih, SideeX Team
addHandler(
  'mouseOut',
  'mouseout',
  function (event: MouseEvent) {
    if (mouseoutLocator !== null && event.target === mouseoutLocator) {
      this.record('mouseOut', locatorBuilders.buildAll(targetOf(event)), '')
    }
    mouseoutLocator = undefined
  },
  true
)
// END

observers.push([
  'FrameDeleted',
  function (mutations) {
    mutations.forEach(async mutation => {
      const removedNodes = await mutation.removedNodes
      if (removedNodes.length && removedNodes[0].nodeName === 'IFRAME') {
        const message: ContentMessage = { frameRemoved: true }
        browser.runtime.sendMessage(message).catch(() => {})
      }
    })
  },
  { childList: true },
])

observers.push([
  'DOMNodeInserted',
  function (mutations) {
    // Nothing pending to record: skip the full-page element count, which
    // would otherwise run on every DOM change of busy pages
    if (!scrollDetector && !nodeInsertedLocator) return
    if (
      pageLoaded === true &&
      window.document.documentElement.getElementsByTagName('*').length > nowNode
    ) {
      // Get list of inserted nodes from the mutations list to simulate 'DOMNodeInserted'.
      const insertedNodes = mutations.reduce<Node[]>((nodes, mutation) => {
        if (mutation.type === 'childList') {
          nodes.push(...Array.from(mutation.addedNodes))
        }
        return nodes
      }, [])
      // If no nodes inserted, just bail.
      if (!insertedNodes.length) {
        return
      }

      if (scrollDetector) {
        //TODO: fix target
        this.record('runScript', 'window.scrollTo(0,' + window.scrollY + ')', '')
        pageLoaded = false
        setTimeout(() => {
          pageLoaded = true
        }, 550)
        scrollDetector = undefined
        nodeInsertedLocator = undefined
      }
      if (nodeInsertedLocator) {
        this.record('mouseOver', locatorBuilders.buildAll(nodeInsertedLocator), '')
        mouseoutLocator = nodeInsertedLocator
        nodeInsertedLocator = undefined
        mouseoverLocator = undefined
      }
    }
  },
  { childList: true, subtree: true },
])

// © Shuo-Heng Shih, SideeX Team
let readyTimeOut: ReturnType<typeof setTimeout> | undefined
let pageLoaded = true
addHandler(
  'checkPageLoaded',
  'readystatechange',
  function (_event: Event) {
    if (window.document.readyState === 'loading') {
      pageLoaded = false
    } else {
      pageLoaded = false
      clearTimeout(readyTimeOut)
      readyTimeOut = setTimeout(() => {
        pageLoaded = true
      }, 1500) //setReady after complete 1.5s
    }
  },
  true
)
// END

// © Yun-Wen Lin, SideeX Team
let getEle: HTMLElement | undefined
let checkFocus = 0
let contentTest: string | undefined
addHandler(
  'editContent',
  'focus',
  function (event: FocusEvent) {
    const target = targetOf(event)
    let editable = target.contentEditable
    if (editable == 'true') {
      getEle = target
      contentTest = getEle.innerHTML
      checkFocus = 1
    }
  },
  true
)
// END

// © Yun-Wen Lin, SideeX Team
addHandler(
  'editContent',
  'blur',
  function (event: FocusEvent) {
    if (checkFocus == 1) {
      if (getEle && event.target == getEle) {
        if (getEle.innerHTML != contentTest) {
          this.record('editContent', locatorBuilders.buildAll(targetOf(event)), getEle.innerHTML)
        }
        checkFocus = 0
      }
    }
  },
  true
)
// END

function findClickableElement(e: Element): Element | null {
  if (!e.tagName) return null
  let tagName = e.tagName.toLowerCase()
  let type = (e as Field).type
  if (
    e.hasAttribute('onclick') ||
    e.hasAttribute('href') ||
    tagName == 'button' ||
    (tagName == 'input' &&
      (type == 'submit' ||
        type == 'button' ||
        type == 'image' ||
        type == 'radio' ||
        type == 'checkbox' ||
        type == 'reset'))
  ) {
    return e
  } else {
    if (e.parentNode != null) {
      return findClickableElement(e.parentNode as Element)
    } else {
      return null
    }
  }
}

//select / addSelect / removeSelect
addHandler(
  'select',
  'focus',
  function (event: FocusEvent) {
    const target = targetOf(event)
    if (target.nodeName) {
      let tagName = target.nodeName.toLowerCase()
      if ('select' == tagName && target.multiple && target.options) {
        let options = target.options
        for (let i = 0; i < options.length; i++) {
          const option = options[i] as TrackedOption
          if (option._wasSelected == null) {
            // is the focus was gained by mousedown event, _wasSelected would be already set
            option._wasSelected = option.selected
          }
        }
      }
    }
  },
  true
)

addHandler('select', 'change', function (event: Event) {
  const target = targetOf(event)
  if (target.tagName) {
    let tagName = target.tagName.toLowerCase()
    if ('select' == tagName && target.options) {
      if (!target.multiple) {
        let option = target.options[target.selectedIndex ?? -1]
        this.record('select', locatorBuilders.buildAll(target), getOptionLocator(option))
      } else {
        let options = target.options
        for (let i = 0; i < options.length; i++) {
          const option = options[i] as TrackedOption
          if (option._wasSelected != option.selected) {
            let value = getOptionLocator(option)
            if (option.selected) {
              this.record('addSelection', locatorBuilders.buildAll(target), value)
            } else {
              this.record('removeSelection', locatorBuilders.buildAll(target), value)
            }
            option._wasSelected = option.selected
          }
        }
      }
    }
  }
})

function getOptionLocator(option: HTMLOptionElement) {
  let label = option.text.replace(/^ *(.*?) *$/, '$1')
  if (label.match(/\xA0/)) {
    // if the text contains &nbsp;
    return (
      'label=regexp:' +
      label
        .replace(/[(\)\[\]\\\^\$\*\+\?\.\|\{\}]/g, function (str) {
          // eslint-disable-line no-useless-escape
          return '\\' + str
        })
        .replace(/\s+/g, function (str) {
          if (str.match(/\xA0/)) {
            if (str.length > 1) {
              return '\\s+'
            } else {
              return '\\s'
            }
          } else {
            return str
          }
        })
    )
  } else {
    return 'label=' + label
  }
}
