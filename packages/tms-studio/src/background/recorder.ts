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
import type { Runtime, Tabs, WebNavigation } from 'webextension-polyfill'
import { addMessageListener, asMessage } from '../common/messages'
import type { BackgroundMessage, ContentMessage, MessageHandler } from '../common/messages'
import type { FieldContext, Target } from '../common/types'
import type WindowSession from './window-session'

/** Records a line. */
export type RecordFunction = (
  command: string,
  target: Target,
  value: string,
  insertBeforeLastCommand?: boolean,
  context?: FieldContext
) => void

/** The attachment state as plain data. */
export interface RecorderState {
  attached: boolean
  sessionId: string | undefined
  lastAttachedTabId: number | undefined
  lastActivatedTabId: number | undefined
}

type SendResponse = (response?: unknown) => void

/** A message handler before it is wrapped by rebind(). */
type RecorderMessageHandler = (
  message: ContentMessage,
  sender: Runtime.MessageSender,
  sendResponse: SendResponse
) => unknown

/** The tab a message came from, when it has one. */
const senderTab = (sender: Runtime.MessageSender | undefined) =>
  sender && sender.tab && sender.tab.id != undefined
    ? (sender.tab as Tabs.Tab & { id: number })
    : null

export default class BackgroundRecorder {
  windowSession: WindowSession
  sessionId: string | undefined
  lastAttachedTabId: number | undefined
  lastActivatedTabId: number | undefined
  isAttaching: boolean
  attached: boolean
  record: RecordFunction
  recordOpensWindow: (windowHandleName: string) => void
  hasRecorded: () => boolean
  isRestored: boolean
  ready: Promise<void>

  constructor(
    windowSession: WindowSession,
    record: RecordFunction,
    recordOpensWindow: (windowHandleName: string) => void,
    hasRecorded: () => boolean
  ) {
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
      addMessageListener(this.attachRecorderRequestHandler as MessageHandler)
      addMessageListener(this.setWindowHandleHandler as MessageHandler)
      addMessageListener(this.setActiveContext as MessageHandler)
      addMessageListener(this.addCommandMessageHandler as MessageHandler)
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
  waitUntilRestored(restored: Promise<unknown>) {
    this.isRestored = false
    const markRestored = () => {
      this.isRestored = true
    }
    this.ready = restored.then(markRestored, markRestored)
  }

  /**
   * @returns the attachment state as plain data
   */
  serialize(): RecorderState {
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
  restore(state: Partial<RecorderState> | null | undefined) {
    if (!state) return
    this.attached = !!state.attached
    this.sessionId = state.sessionId
    this.lastAttachedTabId = state.lastAttachedTabId
    this.lastActivatedTabId = state.lastActivatedTabId
  }

  /** The window handles of the tabs in the current recording, by tab ID. */
  get sessionTabs(): Record<number, string> | undefined {
    return this.sessionId === undefined
      ? undefined
      : this.windowSession.openedTabIds[this.sessionId]
  }

  async attachToTab(tabId: number) {
    let attached = false
    const message: BackgroundMessage = { attachRecorder: true }
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        await browser.tabs.sendMessage(tabId, message)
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

  async detachFromTab(tabId: number) {
    const message: BackgroundMessage = { detachRecorder: true }
    await browser.tabs.sendMessage(tabId, message).catch(() => {
      // the tab was deleted during the test, ignoring
    })
  }

  async reattachToTab(tabId: number) {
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
  tabsOnActivatedHandler(activeInfo: Tabs.OnActivatedActiveInfoType) {
    this.lastActivatedTabId = activeInfo.tabId
    const sessionId = this.sessionId
    if (!sessionId) {
      return
    }
    const sessionTabs = this.windowSession.openedTabIds[sessionId]
    if (!sessionTabs) {
      return
    }

    if (this.doesTabBelongToRecording(activeInfo.tabId)) {
      this.reattachToTab(activeInfo.tabId)
    }

    // Because event listener is so fast that selectWindow command is added
    // before other commands like clicking a link to browse in new tab.
    // Delay a little time to add command in order.
    setTimeout(() => {
      if (
        this.windowSession.currentUsedTabId[sessionId] === activeInfo.tabId &&
        this.windowSession.currentUsedWindowId[sessionId] === activeInfo.windowId
      )
        return
      // If no command has been recorded, ignore selectWindow command
      // until the user has select a starting page to record the commands
      if (!this.hasRecorded()) return
      // Ignore all unknown tabs, the activated tab may not derived from
      // other opened tabs, or it may managed by other SideeX panels
      if (sessionTabs[activeInfo.tabId] == undefined) return
      // Tab information has existed, add selectWindow command
      this.windowSession.currentUsedTabId[sessionId] = activeInfo.tabId
      this.windowSession.currentUsedWindowId[sessionId] = activeInfo.windowId
      this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
      this.record('selectWindow', [[`handle=\${${sessionTabs[activeInfo.tabId]}}`]], '')
    }, 150)
  }

  windowsOnFocusChangedHandler(windowId: number) {
    const sessionId = this.sessionId
    if (!sessionId) {
      return
    }
    if (!this.windowSession.openedTabIds[sessionId]) {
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
          tab.id !== undefined &&
          this.windowSession.openedTabIds[sessionId] &&
          this.doesTabBelongToRecording(tab.id)
        ) {
          this.reattachToTab(tab.id)
        }
      })

    // If the activated window is the same as the last, just do nothing
    // selectWindow command will be handled by tabs.onActivated listener
    // if there also has a event of switching a activated tab
    if (this.windowSession.currentUsedWindowId[sessionId] === windowId) return

    browser.tabs
      .query({
        windowId: windowId,
        active: true,
      })
      .then(tabs => {
        const tab = tabs[0]
        if (!tab || tab.id === undefined || this.isPrivilegedPage(tab.url)) {
          return
        }

        // The activated tab is not the same as the last
        if (tab.id !== this.windowSession.currentUsedTabId[sessionId]) {
          // If no command has been recorded, ignore selectWindow command
          // until the user has select a starting page to record commands
          if (!this.hasRecorded()) return

          // Ignore all unknown tabs, the activated tab may not derived from
          // other opened tabs, or it may managed by other SideeX panels
          const sessionTabs = this.windowSession.openedTabIds[sessionId]
          if (sessionTabs[tab.id] == undefined) return

          // Tab information has existed, add selectWindow command
          this.windowSession.currentUsedWindowId[sessionId] = windowId
          this.windowSession.currentUsedTabId[sessionId] = tab.id
          this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
          this.record('selectWindow', [[`handle=\${${sessionTabs[tab.id]}}`]], '')
        }
      })
  }

  tabsOnRemovedHandler(tabId: number, _removeInfo?: Tabs.OnRemovedRemoveInfoType) {
    const sessionId = this.sessionId
    if (!sessionId) {
      return
    }
    const sessionTabs = this.windowSession.openedTabIds[sessionId]
    if (!sessionTabs) {
      return
    }

    if (sessionTabs[tabId] != undefined) {
      const currentTabId = this.windowSession.currentUsedTabId[sessionId]
      if (currentTabId !== tabId) {
        this.record('selectWindow', [[`handle=\${${sessionTabs[tabId]}}`]], '')
        this.record('close', '', '')
        this.record(
          'selectWindow',
          [[`handle=\${${currentTabId === undefined ? undefined : sessionTabs[currentTabId]}}`]],
          ''
        )
      } else {
        this.record('close', '', '')
      }
      delete sessionTabs[tabId]
      this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
    }
  }

  webNavigationOnCreatedNavigationTargetHandler(
    details: WebNavigation.OnCreatedNavigationTargetDetailsType
  ) {
    // we can't necessarily know that this will indicate a tab being
    // activated, and we hope tabs.onActivated will get called for us
    const sessionTabs = this.sessionTabs
    if (!this.sessionId || !sessionTabs) return
    if (sessionTabs[details.sourceTabId] != undefined) {
      const handle = `win${Math.floor(Math.random() * 10000)}`
      sessionTabs[details.tabId] = handle
      this.recordOpensWindow(handle)
      // Not in every browser's event, despite the type
      const windowId = (details as { windowId?: number }).windowId
      if (windowId != undefined) {
        this.windowSession.setOpenedWindow(windowId)
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(details.tabId).then(tabInfo => {
          if (tabInfo.windowId !== undefined) this.windowSession.setOpenedWindow(tabInfo.windowId)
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

  attachRecorderRequestHandler(
    message: ContentMessage,
    sender: Runtime.MessageSender,
    sendResponse: SendResponse
  ) {
    if (message.attachRecorderRequest) {
      const tab = senderTab(sender)
      if (!tab) {
        return sendResponse(false)
      }
      if (this.doesTabBelongToRecording(tab.id)) {
        return sendResponse(this.attached)
      }
      return sendResponse(false)
    }
  }

  setWindowHandleHandler(
    message: ContentMessage,
    sender: Runtime.MessageSender,
    sendResponse: SendResponse
  ) {
    if (message.setWindowHandle) {
      const tab = senderTab(sender)
      const { sessionId, handle } = message
      if (!tab || sessionId === undefined || handle === undefined) {
        return sendResponse(false)
      }
      if (!this.windowSession.openedTabIds[sessionId]) {
        this.initSession(tab, sessionId)
      }
      this.windowSession.openedTabIds[sessionId][tab.id] = handle
      if (tab.windowId != undefined) {
        this.windowSession.setOpenedWindow(tab.windowId)
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(tab.id).then(tabInfo => {
          if (tabInfo.windowId !== undefined) this.windowSession.setOpenedWindow(tabInfo.windowId)
        })
      }
      this.windowSession.openedTabCount[sessionId]++
      return sendResponse(true)
    }
  }

  setActiveContext(
    message: ContentMessage,
    sender: Runtime.MessageSender,
    sendResponse: SendResponse
  ) {
    if (message.setActiveContext) {
      const tab = senderTab(sender)
      const { sessionId, frameLocation } = message
      if (!tab || sessionId === undefined || frameLocation === undefined) {
        return sendResponse(false)
      }
      this.windowSession.currentUsedFrameLocation[sessionId] = frameLocation
      this.windowSession.currentUsedTabId[sessionId] = tab.id

      if (tab.windowId != undefined) {
        this.windowSession.currentUsedWindowId[sessionId] = tab.windowId
      } else {
        // Google Chrome does not support windowId.
        // Retrieve windowId from tab information.
        browser.tabs.get(tab.id).then(tabInfo => {
          this.windowSession.currentUsedWindowId[sessionId] = tabInfo.windowId
        })
      }
      return sendResponse(true)
    }
  }

  addCommandMessageHandler(
    message: ContentMessage,
    sender: Runtime.MessageSender,
    sendResponse: SendResponse
  ) {
    if (!this.attached && !this.isAttaching) return
    const tab = senderTab(sender)
    if (!tab) return
    if (message.frameRemoved) {
      const reply: BackgroundMessage = { recalculateFrameLocation: true }
      browser.tabs.sendMessage(tab.id, reply)
      return sendResponse(true)
    }
    if (
      !message.command ||
      tab.windowId === undefined ||
      this.windowSession.openedWindowIds[tab.windowId] == undefined
    ) {
      return
    }
    sendResponse(true)

    if (!this.hasRecorded()) {
      this.record('open', tab.url || '', '')
    }

    const sessionId = this.sessionId
    const sessionTabs = this.sessionTabs
    if (!sessionId || !sessionTabs || sessionTabs[tab.id] == undefined) return

    if (this.windowSession.currentUsedTabId[sessionId] != tab.id) {
      this.windowSession.currentUsedTabId[sessionId] = tab.id
      this.windowSession.currentUsedWindowId[sessionId] = tab.windowId
      this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
      this.record('selectWindow', [[`handle=\${${sessionTabs[tab.id]}}`]], '')
    }

    const frameLocation = message.frameLocation || 'root'
    if (frameLocation !== this.windowSession.currentUsedFrameLocation[sessionId]) {
      let newFrameLevels = frameLocation.split(':')
      let oldFrameLevels = this.windowSession.currentUsedFrameLocation[sessionId].split(':')
      while (oldFrameLevels.length > newFrameLevels.length) {
        this.record('selectFrame', 'relative=parent', '')
        oldFrameLevels.pop()
      }
      while (
        oldFrameLevels.length != 0 &&
        oldFrameLevels[oldFrameLevels.length - 1] != newFrameLevels[oldFrameLevels.length - 1]
      ) {
        this.record('selectFrame', 'relative=parent', '')
        oldFrameLevels.pop()
      }
      while (oldFrameLevels.length < newFrameLevels.length) {
        this.record('selectFrame', 'index=' + newFrameLevels[oldFrameLevels.length], '')
        oldFrameLevels.push(newFrameLevels[oldFrameLevels.length])
      }
      this.windowSession.currentUsedFrameLocation[sessionId] = frameLocation
    }

    const target = message.target ?? ''
    const value = message.value ?? ''
    this.sendRecordNotification(tab.id, message.command, target, value)
    this.record(message.command, target, value, message.insertBeforeLastCommand, message.context)
  }

  sendRecordNotification(tabId: number, command: string, target: Target, value: string) {
    const message: BackgroundMessage = {
      recordNotification: true,
      command,
      target,
      value,
    }
    browser.tabs.sendMessage(tabId, message, { frameId: 0 }).catch(() => {})
  }

  isPrivilegedPage(url: string | undefined): boolean {
    if (!url) return false
    if (url.substr(0, 13) == 'moz-extension' || url.substr(0, 16) == 'chrome-extension') {
      return true
    }
    return false
  }

  rebind() {
    // Tab and window events: wait for restored state, then only act while
    // a recording is attached
    const whileRecording =
      <A extends unknown[]>(handler: (...args: A) => void) =>
      (...args: A) =>
        this.ready.then(() => {
          if (this.attached || this.isAttaching) return handler.apply(this, args)
        })
    // Messages: answered immediately once restored; before that, the reply is
    // delivered through the returned promise after restoration
    const afterRestore =
      (
        isRelevant: (message: ContentMessage) => unknown,
        handler: RecorderMessageHandler
      ): RecorderMessageHandler =>
      (rawMessage, sender, sendResponse) => {
        const message = asMessage<ContentMessage>(rawMessage)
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

  async attach(sessionId: string) {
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

  async attachWithTab(sessionId: string, tab: Tabs.Tab) {
    if (this.attached || this.isAttaching) {
      return
    }
    if (tab.id === undefined) throw new Error('The recording tab has no ID.')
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
    if (this.lastAttachedTabId !== undefined) await this.detachFromTab(this.lastAttachedTabId)
    this.lastAttachedTabId = undefined
    this.attached = false
  }

  // this will attempt to connect to a previous recording
  // else it will create a new window for recording
  async attachToExistingRecording() {
    const sessionId = this.sessionId
    if (!sessionId) throw new Error('No recording session to attach to.')
    const windowId = this.windowSession.currentUsedWindowId[sessionId]
    if (windowId) {
      // test was recorded before and has a dedicated window
      const win = await browser.windows.update(windowId, {
        focused: true,
      })
      const tab = (
        await browser.tabs.query({
          windowId: win.id,
          active: true,
        })
      )[0]
      this.windowSession.currentUsedTabId[sessionId] = tab.id
      if (tab.id !== undefined) this.reattachToTab(tab.id)
    } else if (this.windowSession.generalUseLastPlayedTestCaseId === sessionId) {
      // the last played test was the one the user wishes to record now
      this.windowSession.dedicateGeneralUseSession(sessionId)
      const dedicatedWindowId = this.windowSession.currentUsedWindowId[sessionId]
      if (dedicatedWindowId !== undefined) {
        await browser.windows.update(dedicatedWindowId, {
          focused: true,
        })
      }
    } else {
      // the test was never recorded before, nor it was the last test ran
      const tabId = await this.getRecordingWindow()
      await this.attachToTab(tabId)
    }
  }

  /** Starts the session in the first normal window's active tab. */
  async getRecordingWindow(): Promise<number> {
    const windows = await browser.windows.getAll({
      populate: true,
      windowTypes: ['normal'],
    })
    const win = windows[0]
    const tab = win && win.tabs && win.tabs.find(tab => tab.active)
    if (!tab || tab.id === undefined || !this.sessionId) {
      throw new Error('No window to record in.')
    }
    this.lastAttachedTabId = tab.id

    this.initSession(tab, this.sessionId)
    this.windowSession.openedTabCount[this.sessionId] = 1
    return tab.id
  }

  initSession(tab: Tabs.Tab, sessionId: string) {
    if (tab.windowId !== undefined) this.windowSession.setOpenedWindow(tab.windowId)
    this.windowSession.openedTabIds[sessionId] = {}

    this.windowSession.currentUsedFrameLocation[sessionId] = 'root'
    this.windowSession.currentUsedTabId[sessionId] = tab.id
    this.windowSession.currentUsedWindowId[sessionId] = tab.windowId
    if (tab.id !== undefined) this.windowSession.openedTabIds[sessionId][tab.id] = 'root'
    this.windowSession.openedTabCount[sessionId] = 0
  }

  doesTabBelongToRecording(tabId: number | undefined): boolean {
    const sessionTabs = this.sessionTabs
    return !!sessionTabs && Object.keys(sessionTabs).includes(`${tabId}`)
  }
}
