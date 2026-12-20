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
// packages/side-recorder/src/background/window-session.js.
// The original code is copyright its Selenium IDE authors, as stated
// above. Changes and new code are copyright 2026 testMate. Both are
// licensed under the Apache License, Version 2.0.

import browser from 'webextension-polyfill'
import type { Tabs } from 'webextension-polyfill'

/** A recording session's ID, or the identifier for general playback. */
export type SessionKey = string | symbol

/** Values kept per session. */
export type PerSession<T> = { [key: SessionKey]: T }

/** The recording bookkeeping as plain data. */
export interface WindowSessionState {
  openedTabIds: PerSession<Record<number, string>>
  openedTabCount: PerSession<number>
  openedWindowIds: Record<number, boolean>
  currentUsedTabId: PerSession<number | undefined>
  currentUsedWindowId: PerSession<number | undefined>
  currentUsedFrameLocation: PerSession<string>
}

export default class WindowSession implements WindowSessionState {
  /** tabs opened during the session: tab ID -> window handle */
  openedTabIds: PerSession<Record<number, string>>
  openedTabCount: PerSession<number>
  openedWindowIds: Record<number, boolean>
  currentUsedTabId: PerSession<number | undefined>
  currentUsedWindowId: PerSession<number | undefined>
  currentUsedFrameLocation: PerSession<string>
  generalUsePlayingWindowId: number | undefined
  generalUseIdentifier: symbol
  generalUseLastPlayedTestCaseId: string | undefined

  constructor() {
    // tabs opened during IDE session
    this.openedTabIds = {}
    // number of tabs opened during IDE session (for select window #)
    this.openedTabCount = {}
    // windows opened during IDE session
    this.openedWindowIds = {}

    this.currentUsedTabId = {}
    this.currentUsedWindowId = {}
    this.currentUsedFrameLocation = {}

    // window to use for general playback (not dedicated to a specific test)
    this.generalUsePlayingWindowId = undefined
    this.generalUseIdentifier = Symbol('GENERAL_USE_IDENTIFIER')

    // the last test case id that was played back using the general use window
    this.generalUseLastPlayedTestCaseId = undefined
  }

  /**
   * The recording bookkeeping as plain data, so it can be saved and restored
   * when an MV3 background (Chrome's service worker, Firefox's event page) is
   * unloaded while idle. Playback-only state is not included.
   */
  serialize(): WindowSessionState {
    return {
      openedTabIds: this.openedTabIds,
      openedTabCount: this.openedTabCount,
      openedWindowIds: this.openedWindowIds,
      currentUsedTabId: this.currentUsedTabId,
      currentUsedWindowId: this.currentUsedWindowId,
      currentUsedFrameLocation: this.currentUsedFrameLocation,
    }
  }

  /**
   * @param state a value previously returned by serialize()
   */
  restore(state: Partial<Record<keyof WindowSessionState, unknown>> | null | undefined) {
    if (!state) return
    const keys = Object.keys(this.serialize()) as Array<keyof WindowSessionState>
    keys.forEach(key => {
      const value = state[key]
      // Saved by serialize(), so each value has the shape of its property
      if (value && typeof value === 'object') Object.assign(this, { [key]: value })
    })
  }

  // set window as opened in the session
  setOpenedWindow(windowId: number) {
    this.openedWindowIds[windowId] = true
  }

  getTabIdsByIdentifier(identifier: SessionKey): number[] {
    return Object.keys(this.openedTabIds[identifier]).map(i => parseInt(i))
  }

  // dedicates all the general used tabs to a specific identifier
  dedicateGeneralUseSession(identifier: string) {
    this.openedTabIds[identifier] = this.openedTabIds[this.generalUseIdentifier]
    delete this.openedTabIds[this.generalUseIdentifier]
    this.openedTabCount[identifier] = this.openedTabCount[
      this.generalUseIdentifier
    ]
    delete this.openedTabCount[this.generalUseIdentifier]
    this.currentUsedTabId[identifier] = this.currentUsedTabId[
      this.generalUseIdentifier
    ]
    delete this.currentUsedTabId[this.generalUseIdentifier]
    this.currentUsedWindowId[identifier] = this.currentUsedWindowId[
      this.generalUseIdentifier
    ]
    delete this.currentUsedWindowId[this.generalUseIdentifier]
    this.currentUsedFrameLocation[identifier] = this.currentUsedFrameLocation[
      this.generalUseIdentifier
    ]
    delete this.currentUsedFrameLocation[this.generalUseIdentifier]
    this.generalUseLastPlayedTestCaseId = undefined
  }

  // removes all tabs from test case except the first one available
  async removeSecondaryTabs(identifier: SessionKey) {
    const tabsIds = this.getTabIdsByIdentifier(identifier)
    const tabs: Tabs.Tab[] = []
    for (let tabId of tabsIds) {
      try {
        tabs.push(await browser.tabs.get(tabId))
      } catch (e) {
        // eslint-disable-line no-empty
      }
    }
    if (tabs.length) {
      // remove all tabs except the first in the window
      const tabIds = tabs.map(tab => tab.id).filter((id): id is number => id !== undefined)
      await browser.tabs.remove(tabIds.slice(1))
      this.currentUsedTabId[identifier] = tabIds[0]
      this.currentUsedFrameLocation[identifier] = 'root'
      this.openedTabCount[identifier] = 1
      this.openedTabIds[identifier] = {
        [tabIds[0]]: 'root',
      }
    }
  }

  async closeAllOpenedWindows() {
    const windowIds = Object.keys(this.openedWindowIds).map(id => parseInt(id))
    for (let windowId of windowIds) {
      await browser.windows.remove(windowId)
    }
    this.openedWindowIds = {}
  }

  async focusPlayingWindow() {
    if (this.generalUsePlayingWindowId === undefined) return
    await browser.windows.update(this.generalUsePlayingWindowId, {
      focused: true,
    })
  }
}
