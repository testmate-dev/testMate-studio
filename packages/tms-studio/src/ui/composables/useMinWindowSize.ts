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

import { onMounted, onUnmounted } from 'vue'
import { UI_WINDOW_SIZE_KEY, minimumWindowSize } from '../../common/ui-window'
import type { Size } from '../../common/ui-window'
import { extensionApi as api } from './useRecorderApi'

const RESIZE_SETTLE_MS = 150

/**
 * Keeps the studio page's viewport at least its minimum size in every
 * browser, and saves the resulting window size so the background can open
 * the next window at that size without a visible resize. Runs from the page
 * because only the page knows its viewport, and Firefox has no
 * windows.onBoundsChanged for the background to listen to. Firefox can also
 * reserve a large part of a popup for hidden toolbars, so the window's own
 * size says little about how much page is visible.
 */
export function useMinWindowSize() {
  let settleTimer: ReturnType<typeof setTimeout> | undefined

  const saveSize = async (size: Partial<Size>) => {
    try {
      await api.storage.local.set({ [UI_WINDOW_SIZE_KEY]: size })
    } catch (e) {
      // not saving only means the next window may need to resize once
    }
  }

  const enforce = async () => {
    try {
      const win = await api.windows.getCurrent()
      // Maximised, minimised and fullscreen sizes are not the user's chosen size
      if (win.state !== 'normal') return
      const size = minimumWindowSize(
        { width: win.width, height: win.height },
        { width: window.outerWidth, height: window.outerHeight },
        { width: window.innerWidth, height: window.innerHeight }
      )
      if (size && win.id !== undefined) await api.windows.update(win.id, size)
      await saveSize(size || { width: win.width, height: win.height })
    } catch (e) {
      // A tiled window may refuse the update; the page still works
      console.warn('[studio window] could not enforce minimum size', e)
    }
  }

  const onResize = () => {
    clearTimeout(settleTimer)
    settleTimer = setTimeout(enforce, RESIZE_SETTLE_MS)
  }

  onMounted(() => {
    window.addEventListener('resize', onResize)
    enforce()
  })

  onUnmounted(() => {
    clearTimeout(settleTimer)
    window.removeEventListener('resize', onResize)
  })
}
