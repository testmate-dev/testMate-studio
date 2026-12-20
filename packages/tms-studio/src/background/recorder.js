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
// packages/side-recorder/src/background/recorder.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'

export default class BackgroundRecorder {
  constructor(windowSession, record, recordOpensWindow, hasRecorded) {
    // The only way to know if a tab is recordable is to assume it is, and verify it sends a record
    // In order to do that we need to optimistically attach the recorder to all tabs, and try to
    // remove it, even if it's in a priviledged tab
    this.windowSession = windowSession
    this.lastAttachedTabId = undefined
    this.lastActivatedTabId = undefined
    this.isAttaching = false
    this.attached = false
    this.record = record
    this.recordOpensWindow = recordOpensWindow
    this.hasRecorded = hasRecorded
    this.isRestored = true
    this.ready = Promise.resolve()
    this.rebind()
    // Listeners are registered once, synchronously: an MV3 background woken
    // by an event only receives it if the listener was added at startup.
    // The handlers ignore events unless a recording is attached.
    if (browser && browser.runtime && browser.runtime.onMessage) {
      browser.runtime.onMessage.addListener(this.attachRecorderRequestHandler)
      browser.runtime.onMessage.addListener(this.setWindowHandleHandler)
      browser.runtime.onMessage.addListener(this.setActiveContext)
      browser.runtime.onMessage.addListener(this.addCommandMessageHandler)
    }
    if (browser && browser.tabs && browser.windows && browser.webNavigation) {
      browser.tabs.onActivated.addListener(this.tabsOnActivatedHandler)
      browser.windows.onFocusChanged.addListener(this.windowsOnFocusChangedHandler)
      browser.tabs.onRemoved.addListener(this.tabsOnRemovedHandler)
      browser.webNavigation.onCreatedNavigationTarget.addListener(
        this.webNavigationOnCreatedNavigationTargetHandler
      )
    }
  }

  /**
   * Holds back event handling until the background has restored its saved
   * state, so events that wake an unloaded background see the recording.
   *
   * @param restored promise that settles once state has been restored
   */
  waitUntilRestored(restored) {
    this.isRestored = false
    const markRestored = () => {
      this.isRestored = true
    }
    this.ready = restored.then(markRestored, markRestored)
  }

  /**
   * @returns {Object} the attachment state as plain data
   */
  serialize() {
    return {
      attached: this.attached,
      sessionId: this.sessionId,
      lastAttachedTabId: this.lastAttachedTabId,
      lastActivatedTabId: this.lastActivatedTabId,
    }
  }

  /**
   * @param state a value previously returned by serialize()
   */
  restore(state) {
    if (!state) return
    this.attached = !!state.attached
    this.sessionId = state.sessionId
    this.lastAttachedTabId = state.lastAttachedTabId
    this.lastActivatedTabId = state.lastActivatedTabId
  }

  async attachToTab(tabId) {
    let attached = false
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        await browser.tabs.sendMessage(tabId, { attachRecorder: true })
        attached = true
        break
      } catch (e) {
        await new Promise(resolve => setTimeout(resolve, 200))
      }
    }
    if (!attached) {
      throw new Error('Recorder content script not available in target tab.')
    }
  }

  async detachFromTab(tabId) {
    await browser.tabs
      .sendMessage(tabId, { detachRecorder: true })
      .catch(() => {
        // the tab was deleted during the test, ignoring
      })
  }

  async reattachToTab(tabId) {
    if (tabId !== this.lastAttachedTabId) {
      if (this.lastAttachedTabId && this.lastAttachedTabId !== tabId) {
        await this.detachFromTab(this.lastAttachedTabId)
      }
      try {
        await this.attachToTab(tabId)
      } catch (e) {
        // tab was created by onCreatedNavigationTarget
        // its not in ready state, but we know it will
        // bootstrap once it is ready
        // so we set the last attached tabId anyway
      }
      this.lastAttachedTabId = tabId
    }
  }

  // TODO: rename method
  tabsOnActivatedHandler(activeInfo) {
    this.lastActivatedTabId = activeInfo.tabId
    if (!this.sessionId) {
      return
    }
    if (!this.windowSession.openedTabIds[this.sessionId]) {
      return
    }

    if (
      this.windowSession.openedTabIds[this.sessionId] &&
      this.doesTabBelongToRecording(activeInfo.tabId)
    ) {
      this.reattachToTab(activeInfo.tabId)
    }

    // Because event listener is so fast that selectWindow command is added
    // before other commands like clicking a link to browse in new tab.
    // Delay a little time to add command in order.
    setTimeout(() => {
      if (
        this.windowSession.currentUsedTabId[this.sessionId] ===
          activeInfo.tabId &&
        this.windowSession.currentUsedWindowId[this.sessionId] ===
          activeInfo.windowId
      )
        return
      // If no command has been recorded, ignore selectWindow command
      // until the user has select a starting page to record the commands
      if (!this.hasRecorded()) return
      // Ignore all unknown tabs, the activated tab may not derived from
      // other opened tabs, or it may managed by other SideeX panels
      if (
        this.windowSession.openedTabIds[this.sessionId][activeInfo.tabId] ==
        undefined
      )
        return
      // Tab information has existed, add selectWindow command
      this.windowSession.currentUsedTabId[this.sessionId] = activeInfo.tabId
      this.windowSession.currentUsedWindowId[this.sessionId] =
        activeInfo.windowId
      this.windowSession.currentUsedFrameLocation[this.sessionId] = 'root'
      this.record(
        'selectWindow',
        [
          [
            `handle=\${${
              this.windowSession.openedTabIds[this.sessionId][activeInfo.tabId]
            }}`,
          ],
        ],
        ''
      )
    }, 150)
  }

  windowsOnFocusChangedHandler(windowId) {
    if (!this.sessionId) {
      return
    }
    if (!this.windowSession.openedTabIds[this.sessionId]) {
      return
    }

    if (windowId === browser.windows.WINDOW_ID_NONE) {
      // In some Linux window managers, WINDOW_ID_NONE will be listened before switching
      // See MDN reference :
      // https://developer.mozilla.org/en-US/Add-ons/WebExtensions/API/windows/onFocusChanged
      return
    }

    browser.tabs
      .query({
        windowId: windowId,
        active: true,
      })
      .then(tabs => {
        const tab = tabs[0]
        this.lastActivatedTabId = tab.id
        if (
          this.windowSession.openedTabIds[this.sessionId] &&
          this.doesTabBelongToRecording(tab.id)
        ) {
          this.reattachToTab(tab.id)
        }
      })

    // If the activated window is the same as the last, just do nothing
    // selectWindow command will be handled by tabs.onActivated listener
    // if there also has a event of switching a activated tab
    if (this.windowSession.currentUsedWindowId[this.sessionId] === windowId)
      return

    browser.tabs
      .query({
        windowId: windowId,
        active: true,
      })
      .then(tabs => {
        if (tabs.length === 0 || this.isPrivilegedPage(tabs[0].url)) {
          return
        }

        // The activated tab is not the same as the last
        if (
          tabs[0].id !== this.windowSession.currentUsedTabId[this.sessionId]
        ) {
          // If no command has been recorded, ignore selectWindow command
          // until the user has select a starting page to record commands
          if (!this.hasRecorded()) return

          // Ignore all unknown tabs, the activated tab may not derived from
          // other opened tabs, or it may managed by other SideeX panels
          if (
            this.windowSession.openedTabIds[this.sessionId][tabs[0].id] ==
            undefined
          )
            return

          // Tab information has existed, add selectWindow command
          this.windowSession.currentUsedWindowId[this.sessionId] = windowId
          this.windowSession.currentUsedTabId[this.sessionId] = tabs[0].id
          this.windowSession.currentUsedFrameLocation[this.sessionId] = 'root'
          this.record(
            'selectWindow',
            [
              [
                `handle=\${${
                  this.windowSession.openedTabIds[this.sessionId][tabs[0].id]
                }}`,
              ],
            ],
            ''
          )
        }
      })
  }

  tabsOnRemovedHandler(tabId, _removeInfo) {
    if (!this.sessionId) {
      return
    }
    if (!this.windowSession.openedTabIds[this.sessionId]) {
      return
    }

    if (this.windowSession.openedTabIds[this.sessionId][tabId] != undefined) {
      if (this.windowSession.currentUsedTabId[this.sessionId] !== tabId) {
        this.record(
          'selectWindow',
          [
            [
              `handle=\${${
                this.windowSession.openedTabIds[this.sessionId][tabId]
              }}`,
            ],
          ],
          ''
        )
        this.record('close', '', '')
        this.record(
          'selectWindow',
          [
            [
              `handle=\${${
                this.windowSession.openedTabIds[this.sessionId][
                  this.windowSession.currentUsedTabId[this.sessionId]
                ]
              }}`,
            ],
          ],
          ''
        )
      } else {
        this.record('close', '', '')
      }
      delete this.windowSession.openedTabIds[this.sessionId][tabId]
      this.windowSession.currentUsedFrameLocation[this.sessionId] = 'root'
    }
  }

  webNavigationOnCreatedNavigationTargetHandler(details) {
    // we can't necessarily know that this will indicate a tab being
    // activated, and we hope tabs.onActivated will get called for us
    if (!this.sessionId) return
    if (
      this.windowSession.openedTabIds[this.sessionId][details.sourceTabId] !=
      undefined
    ) {
      this.windowSession.openedTabIds[this.sessionId][
        details.tabId
      ] = `win${Math.floor(Math.random() * 10000)}`
      this.recordOpensWindow(
        this.windowSession.openedTabIds[this.sessionId][details.tabId]
      )
      if (details.windowId != undefined) {
        this.windowSession.setOpenedWindow(details.windowId)
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(details.tabId).then(tabInfo => {
          this.windowSession.setOpenedWindow(tabInfo.windowId)
        })
      }
      this.windowSession.openedTabCount[this.sessionId]++
      if (
        this.lastAttachedTabId !== this.lastActivatedTabId &&
        this.lastActivatedTabId === details.tabId
      ) {
        this.reattachToTab(details.tabId)
      }
    }
  }

  attachRecorderRequestHandler(message, sender, sendResponse) {
    if (message.attachRecorderRequest) {
      if (!sender || !sender.tab || sender.tab.id == undefined) {
        return sendResponse(false)
      }
      if (this.doesTabBelongToRecording(sender.tab.id)) {
        return sendResponse(this.attached)
      }
      return sendResponse(false)
    }
  }

  setWindowHandleHandler(message, sender, sendResponse) {
    if (message.setWindowHandle) {
      if (!sender || !sender.tab || sender.tab.id == undefined) {
        return sendResponse(false)
      }
      if (!this.windowSession.openedTabIds[message.sessionId]) {
        this.initSession(sender.tab, message.sessionId)
      }
      this.windowSession.openedTabIds[message.sessionId][sender.tab.id] =
        message.handle
      if (sender.tab.windowId != undefined) {
        this.windowSession.setOpenedWindow(sender.tab.windowId)
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(sender.tab.id).then(tabInfo => {
          this.windowSession.setOpenedWindow(tabInfo.windowId)
        })
      }
      this.windowSession.openedTabCount[message.sessionId]++
      return sendResponse(true)
    }
  }

  setActiveContext(message, sender, sendResponse) {
    if (message.setActiveContext) {
      if (!sender || !sender.tab || sender.tab.id == undefined) {
        return sendResponse(false)
      }
      const { sessionId, frameLocation } = message
      this.windowSession.currentUsedFrameLocation[sessionId] = frameLocation
      this.windowSession.currentUsedTabId[sessionId] = sender.tab.id

      if (sender.tab.windowId != undefined) {
        this.windowSession.currentUsedWindowId[sessionId] = sender.tab.windowId
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(sender.tab.id).then(tabInfo => {
          this.windowSession.currentUsedWindowId[sessionId] = tabInfo.windowId
        })
      }
      return sendResponse(true)
    }
  }

  addCommandMessageHandler(message, sender, sendResponse) {
    if (!this.attached && !this.isAttaching) return
    if (message.frameRemoved) {
      browser.tabs.sendMessage(sender.tab.id, {
        recalculateFrameLocation: true,
      })
      return sendResponse(true)
    }
    if (
      !message.command ||
      this.windowSession.openedWindowIds[sender.tab.windowId] == undefined
    ) {
      return
    }
    sendResponse(true)

    if (!this.hasRecorded()) {
      this.record('open', sender.tab.url, '')
    }

    if (
      this.windowSession.openedTabIds[this.sessionId][sender.tab.id] ==
      undefined
    )
      return

    if (this.windowSession.currentUsedTabId[this.sessionId] != sender.tab.id) {
      this.windowSession.currentUsedTabId[this.sessionId] = sender.tab.id
      this.windowSession.currentUsedWindowId[this.sessionId] =
        sender.tab.windowId
      this.windowSession.currentUsedFrameLocation[this.sessionId] = 'root'
      this.record(
        'selectWindow',
        [
          [
            `handle=\${${
              this.windowSession.openedTabIds[this.sessionId][sender.tab.id]
            }}`,
          ],
        ],
        ''
      )
    }

    if (
      message.frameLocation !==
      this.windowSession.currentUsedFrameLocation[this.sessionId]
    ) {
      let newFrameLevels = message.frameLocation.split(':')
      let oldFrameLevels = this.windowSession.currentUsedFrameLocation[
        this.sessionId
      ].split(':')
      while (oldFrameLevels.length > newFrameLevels.length) {
        this.record('selectFrame', 'relative=parent', '')
        oldFrameLevels.pop()
      }
      while (
        oldFrameLevels.length != 0 &&
        oldFrameLevels[oldFrameLevels.length - 1] !=
          newFrameLevels[oldFrameLevels.length - 1]
      ) {
        this.record('selectFrame', 'relative=parent', '')
        oldFrameLevels.pop()
      }
      while (oldFrameLevels.length < newFrameLevels.length) {
        this.record(
          'selectFrame',
          'index=' + newFrameLevels[oldFrameLevels.length],
          ''
        )
        oldFrameLevels.push(newFrameLevels[oldFrameLevels.length])
      }
      this.windowSession.currentUsedFrameLocation[this.sessionId] =
        message.frameLocation
    }

    this.sendRecordNotification(
      sender.tab.id,
      message.command,
      message.target,
      message.value
    )
    this.record(
      message.command,
      message.target,
      message.value,
      message.insertBeforeLastCommand,
      message.context
    )
  }

  sendRecordNotification(tabId, command, target, value) {
    browser.tabs
      .sendMessage(
        tabId,
        {
          recordNotification: true,
          command,
          target,
          value,
        },
        {
          frameId: 0,
        }
      )
      .catch(() => {})
  }

  isPrivilegedPage(url) {
    if (
      url.substr(0, 13) == 'moz-extension' ||
      url.substr(0, 16) == 'chrome-extension'
    ) {
      return true
    }
    return false
  }

  rebind() {
    // Tab and window events: wait for restored state, then only act while
    // a recording is attached
    const whileRecording = handler => (...args) =>
      this.ready.then(() => {
        if (this.attached || this.isAttaching) return handler.apply(this, args)
      })
    // Messages: answered immediately once restored; before that, the reply is
    // delivered through the returned promise after restoration
    const afterRestore = (isRelevant, handler) => (message, sender, sendResponse) => {
      if (!message || !isRelevant(message)) return
      if (this.isRestored) return handler.call(this, message, sender, sendResponse)
      return this.ready.then(
        () =>
          new Promise(resolve => {
            const result = handler.call(this, message, sender, resolve)
            if (result !== true) resolve(result)
          })
      )
    }
    this.tabsOnActivatedHandler = whileRecording(this.tabsOnActivatedHandler)
    this.windowsOnFocusChangedHandler = whileRecording(this.windowsOnFocusChangedHandler)
    this.tabsOnRemovedHandler = whileRecording(this.tabsOnRemovedHandler)
    this.webNavigationOnCreatedNavigationTargetHandler = whileRecording(
      this.webNavigationOnCreatedNavigationTargetHandler
    )
    this.setWindowHandleHandler = afterRestore(m => m.setWindowHandle, this.setWindowHandleHandler)
    this.setActiveContext = afterRestore(m => m.setActiveContext, this.setActiveContext)
    this.addCommandMessageHandler = afterRestore(
      m => m.command || m.frameRemoved,
      this.addCommandMessageHandler
    )
    this.attachRecorderRequestHandler = afterRestore(
      m => m.attachRecorderRequest,
      this.attachRecorderRequestHandler
    )
  }

  async attach(sessionId) {
    if (this.attached || this.isAttaching) {
      return
    }
    try {
      this.isAttaching = true
      this.sessionId = sessionId
      await this.attachToExistingRecording()

      this.attached = true
      this.isAttaching = false
    } catch (err) {
      this.isAttaching = false
      throw err
    }
  }

  async attachWithTab(sessionId, tab) {
    if (this.attached || this.isAttaching) {
      return
    }
    try {
      this.isAttaching = true
      this.sessionId = sessionId
      this.lastAttachedTabId = tab.id
      this.initSession(tab, sessionId)
      this.windowSession.openedTabCount[sessionId] = 1
      await this.attachToTab(tab.id)

      this.attached = true
      this.isAttaching = false
    } catch (err) {
      this.isAttaching = false
      throw err
    }
  }

  async detach() {
    if (!this.attached) {
      return
    }
    await this.detachFromTab(this.lastAttachedTabId)
    this.lastAttachedTabId = undefined
    this.attached = false
  }

  // this will attempt to connect to a previous recording
  // else it will create a new window for recording
  async attachToExistingRecording() {
    if (this.windowSession.currentUsedWindowId[this.sessionId]) {
      // test was recorded before and has a dedicated window
      const win = await browser.windows.update(
        this.windowSession.currentUsedWindowId[this.sessionId],
        {
          focused: true,
        }
      )
      const tab = (
        await browser.tabs.query({
          windowId: win.id,
          active: true,
        })
      )[0]
      this.windowSession.currentUsedTabId[this.sessionId] = tab.id
      this.reattachToTab(tab.id)
    } else if (
      this.windowSession.generalUseLastPlayedTestCaseId === this.sessionId
    ) {
      // the last played test was the one the user wishes to record now
      this.windowSession.dedicateGeneralUseSession(this.sessionId)
      await browser.windows.update(
        this.windowSession.currentUsedWindowId[this.sessionId],
        {
          focused: true,
        }
      )
    } else {
      // the test was never recorded before, nor it was the last test ran
      await this.getRecordingWindow()
      await this.attachToTab(this.lastAttachedTabId)
    }
  }

  async getRecordingWindow() {
    const windows = await browser.windows.getAll({
      populate: true,
      windowTypes: ['normal'],
    })
    const win = windows[0]
    const tab = win.tabs.find(tab => tab.active)
    this.lastAttachedTabId = tab.id

    this.initSession(tab, this.sessionId)
    this.windowSession.openedTabCount[this.sessionId] = 1
  }

  initSession(tab, sessionId) {
    this.windowSession.setOpenedWindow(tab.windowId)
    this.windowSession.openedTabIds[sessionId] = {}

    this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
    this.windowSession.currentUsedTabId[sessionId] = tab.id
    this.windowSession.currentUsedWindowId[sessionId] = tab.windowId
    this.windowSession.openedTabIds[sessionId][tab.id] = 'root'
    this.windowSession.openedTabCount[sessionId] = 0
  }

  doesTabBelongToRecording(tabId) {
    return (
      this.windowSession.openedTabIds[this.sessionId] &&
      Object.keys(this.windowSession.openedTabIds[this.sessionId]).includes(
        `${tabId}`
      )
    )
  }
}
