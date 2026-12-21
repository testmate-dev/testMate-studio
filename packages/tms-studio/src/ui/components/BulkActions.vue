<!--
  Copyright 2026 testMate

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
-->

<template>
  <div class="bulk-actions" role="toolbar" aria-label="Edit lines">
    <button
      class="bulk-icon-btn bulk-history"
      type="button"
      :disabled="!history.canUndo"
      :title="historyTitle('Undo', history.undoLabel, undoShortcut)"
      :aria-label="historyTitle('Undo', history.undoLabel, undoShortcut)"
      @click="$emit('undo')"
      v-html="icons.undo"
    ></button>
    <button
      class="bulk-icon-btn bulk-history"
      type="button"
      :disabled="!history.canRedo"
      :title="historyTitle('Redo', history.redoLabel, redoShortcut)"
      :aria-label="historyTitle('Redo', history.redoLabel, redoShortcut)"
      @click="$emit('redo')"
      v-html="icons.redo"
    ></button>
    <span class="bulk-divider" aria-hidden="true"></span>
    <button
      class="bulk-icon-btn bulk-delete"
      type="button"
      :disabled="!hasSelectedSteps"
      title="Delete selected"
      @click="$emit('delete-selected')"
      v-html="icons.trash"
    ></button>
    <button
      class="bulk-icon-btn bulk-copy"
      type="button"
      :disabled="!hasSelectedSteps"
      title="Copy selected"
      @click="$emit('copy-selected')"
      v-html="icons.copy"
    ></button>
    <button
      class="bulk-icon-btn bulk-cut"
      type="button"
      :disabled="!hasSelectedSteps"
      title="Cut selected"
      @click="$emit('cut-selected')"
      v-html="icons.scissors"
    ></button>
    <!-- Tooltip lives on the wrapper so it shows while the button is disabled -->
    <span class="bulk-function-wrap" :title="createFunctionTitle">
      <button
        class="bulk-icon-btn bulk-function"
        type="button"
        :disabled="!canCreateFunction"
        aria-label="Create function from selected"
        @click="$emit('create-function')"
      >
        <span class="fx-label">f(x)</span>
      </button>
    </span>
    <button
      class="bulk-icon-btn bulk-paste"
      :class="{ active: isPasteMode }"
      type="button"
      :disabled="copiedStepsCount === 0"
      :title="isPasteMode ? 'Cancel paste mode' : 'Paste copied'"
      @click="$emit('paste-click')"
      v-html="icons.paste"
    ></button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import type { PropType } from 'vue'
import type { HistoryStatus } from '../../common/types'
import type { Icons } from '../types'

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

export default defineComponent({
  emits: ['undo', 'redo', 'delete-selected', 'copy-selected', 'cut-selected', 'create-function', 'paste-click'],
  props: {
    history: { type: Object as PropType<HistoryStatus>, required: true },
    hasSelectedSteps: { type: Boolean, required: true },
    canCreateFunction: { type: Boolean, required: true },
    createFunctionTitle: { type: String, required: true },
    copiedStepsCount: { type: Number, required: true },
    isPasteMode: { type: Boolean, required: true },
    icons: { type: Object as PropType<Icons>, required: true },
  },
  setup() {
    /** e.g. "Undo Delete line (Ctrl+Z)" */
    const historyTitle = (action: string, label: string | null, shortcut: string) =>
      `${action}${label ? ` ${label}` : ''} (${shortcut})`
    return {
      historyTitle,
      undoShortcut: isMac ? '⌘Z' : 'Ctrl+Z',
      redoShortcut: isMac ? '⇧⌘Z' : 'Ctrl+Y',
    }
  },
})
</script>
