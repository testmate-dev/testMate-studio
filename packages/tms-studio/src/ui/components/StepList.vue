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
  <div class="steps" :class="{ 'show-checkboxes': hasSelectedSteps }">
    <div v-if="steps.length === 0" class="empty">No recorded steps yet.</div>
    <div
      v-for="(item, index) in steps"
      :key="item._uiId"
      class="step-item"
      :class="{
        'function-block': isFunctionItem(item),
        collapsed: isFunctionItem(item) && item.collapsed,
        selected: selectedStepIds.has(item._uiId),
        suggested: isSuggested(index),
        dragging: draggingStepId === item._uiId,
        'paste-target': isPasteMode,
      }"
    >
      <button
        v-if="isPasteMode"
        class="paste-insert paste-insert-before"
        :title="`Paste before this ${isFunctionItem(item) ? 'function' : 'step'}`"
        @click="$emit('paste-insert', item._uiId, 'before')"
        v-html="icons.plus"
      ></button>
      <button
        v-if="isPasteMode"
        class="paste-insert paste-insert-after"
        :title="`Paste after this ${isFunctionItem(item) ? 'function' : 'step'}`"
        @click="$emit('paste-insert', item._uiId, 'after')"
        v-html="icons.plus"
      ></button>

      <div class="step" :class="{ 'function-header': isFunctionItem(item) }">
        <label class="step-select">
          <input
            class="step-checkbox"
            type="checkbox"
            :checked="selectedStepIds.has(item._uiId)"
            @mousedown="preventShiftTextSelection"
            @click="$emit('toggle-select', item._uiId, $event.shiftKey)"
          />
        </label>

        <template v-if="isFunctionItem(item)">
          <button
            class="function-toggle"
            type="button"
            :title="item.collapsed ? 'Expand function' : 'Collapse function'"
            :aria-expanded="!item.collapsed"
            @click="$emit('toggle-collapse', item._uiId)"
            v-html="item.collapsed ? icons.caretRight : icons.caretDown"
          ></button>
          <div class="step-text function-title">
            <template v-if="renamingId === item._uiId">
              <span>{{ index + 1 }}. </span>
              <input
                ref="renameInput"
                v-model="renameValue"
                class="function-rename-input"
                :class="{ invalid: renameInvalid }"
                aria-label="Function name"
                @keydown.enter.prevent="commitRename"
                @keydown.esc.prevent="cancelRename"
                @blur="onRenameBlur"
              />
            </template>
            <span v-else-if="!definitionOf(item)" class="function-signature"
              >{{ index + 1 }}. Missing function</span
            >
            <span v-else class="function-signature"
              ><span
                class="function-name"
                title="Double-click to rename"
                @dblclick="startRename(item)"
                >{{ index + 1 }}. {{ definitionOf(item)?.name }}</span
              >(<template v-for="(text, parameterIndex) in callParameters(item)" :key="parameterIndex"
                ><template v-if="parameterIndex > 0">, </template
                ><span
                  class="function-argument"
                  :class="{ missing: !hasValue(item, parameterIndex) }"
                  title="Click to enter a value"
                  @click="$emit('edit-arguments', item._uiId, parameterIndex)"
                  >{{ text }}</span
                ></template
              >)</span
            >
            <span class="function-count"
              >{{ lineCount(item) }} line{{ lineCount(item) === 1 ? '' : 's' }}</span
            >
          </div>
          <div class="step-controls">
            <button
              class="step-edit"
              title="Edit function"
              @click="$emit('edit-function', item._uiId)"
              v-html="icons.pen"
            ></button>
            <button
              class="step-delete"
              title="Delete function"
              @click="$emit('delete-step', item._uiId)"
              v-html="icons.trash"
            ></button>
            <button
              class="step-handle"
              title="Drag to reorder"
              @mousedown="$emit('drag-start', $event, item._uiId)"
              v-html="icons.grip"
            ></button>
          </div>
        </template>

        <template v-else>
          <div class="step-text">{{ stepText(item, `${index + 1}`) }}</div>
          <div class="step-controls">
            <button
              class="step-delete"
              title="Delete step"
              @click="$emit('delete-step', item._uiId)"
              v-html="icons.trash"
            ></button>
            <button
              class="step-handle"
              title="Drag to reorder"
              @mousedown="$emit('drag-start', $event, item._uiId)"
              v-html="icons.grip"
            ></button>
          </div>
        </template>
      </div>

      <CallArguments
        v-if="isFunctionItem(item) && isEditingArguments(item)"
        :key="argumentEditor?.token"
        :fn="definitionOf(item)!"
        :values="item.arguments || {}"
        :focus-index="argumentEditor?.focusIndex"
        @save="$emit('save-arguments', item._uiId, $event)"
        @cancel="$emit('cancel-arguments')"
      />

      <template v-if="isFunctionItem(item) && !item.collapsed">
        <div
          v-for="row in callRows(item, `${index + 1}`)"
          :key="row.key"
          class="step function-child"
          :class="{ 'function-child-call': row.isCall }"
          :style="{ paddingLeft: `${64 + row.depth * 16}px` }"
        >
          <div class="step-text">{{ row.text }}</div>
        </div>
      </template>

      <div
        v-if="suggestion && suggestion.end === index"
        class="suggestion-tip"
        role="status"
      >
        <div class="suggestion-text">{{ suggestionText }}</div>
        <div v-if="suggestion.kind === 'form' && suggestion.groupLabel" class="suggestion-detail">
          {{ suggestion.groupLabel }}
        </div>
        <div class="suggestion-actions">
          <template v-if="suggestion.kind === 'match'">
            <button class="primary" type="button" @click="$emit('accept-suggestion', 'use')">
              Use {{ functionName(suggestion.functionId) }}
            </button>
            <button type="button" @click="$emit('accept-suggestion', 'create')">Add as new</button>
          </template>
          <button
            v-else
            class="primary"
            type="button"
            @click="$emit('accept-suggestion', 'create')"
          >
            {{ suggestion.kind === 'wrap' ? 'Wrap in function' : 'Create function' }}
          </button>
          <button type="button" @click="$emit('dismiss-suggestion')">Dismiss</button>
        </div>
      </div>
    </div>
    <InsertMenu
      v-if="steps.length > 0"
      :functions="functions"
      :icons="icons"
      @insert-function="onInsertFunction"
    />
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, ref } from 'vue'
import type { PropType } from 'vue'
import {
  bindArguments,
  formatSignature,
  isFunctionItem,
  isValidIdentifier,
  signatureParameters,
} from '../utils/function-utils'
import CallArguments from './CallArguments.vue'
import InsertMenu from './InsertMenu.vue'
import type {
  CallArguments as ArgumentValues,
  FunctionCall,
  FunctionDefinition,
  Suggestion,
} from '../../common/types'
import type { ArgumentEditorState, CallRow, Icons, StepTextFunction, UiCall, UiItem } from '../types'

/** A call as shown in the list: top-level calls and nested rows have a UI ID. */
type ListedCall = FunctionCall & { _uiId?: string }

const MAX_NESTING = 20

export default defineComponent({
  components: { CallArguments, InsertMenu },
  emits: {
    'toggle-select': (_stepId: string, _extendRange: boolean) => true,
    'delete-step': (_stepId: string) => true,
    'drag-start': (_event: MouseEvent, _stepId: string) => true,
    'paste-insert': (_stepId: string, _position: 'before' | 'after') => true,
    'toggle-collapse': (_callId: string) => true,
    'edit-function': (_callId: string) => true,
    'rename-function': (_callId: string, _name: string) => true,
    'accept-suggestion': (_action: 'create' | 'use') => true,
    'dismiss-suggestion': () => true,
    'insert-function': (_functionId: string) => true,
    'edit-arguments': (_callId: string, _focusIndex?: number) => true,
    'save-arguments': (_callId: string, _args: ArgumentValues) => true,
    'cancel-arguments': () => true,
  },
  props: {
    steps: { type: Array as PropType<UiItem[]>, required: true },
    selectedStepIds: { type: Object as PropType<Set<string>>, required: true },
    hasSelectedSteps: { type: Boolean, required: true },
    isPasteMode: { type: Boolean, required: true },
    draggingStepId: { type: String as PropType<string | null>, default: null },
    icons: { type: Object as PropType<Icons>, required: true },
    stepText: { type: Function as PropType<StepTextFunction>, required: true },
    // the recording's function library
    functions: { type: Array as PropType<FunctionDefinition[]>, default: () => [] },
    // the current "make this a function" suggestion, if any
    suggestion: { type: Object as PropType<Suggestion | null>, default: null },
    // the call whose values are being entered: { callId, focusIndex, token }
    argumentEditor: { type: Object as PropType<ArgumentEditorState | null>, default: null },
  },
  setup(props, { emit }) {
    const functionsById = computed(() => new Map(props.functions.map(fn => [fn.id, fn])))

    const definitionOf = (call: ListedCall) => functionsById.value.get(call.functionId)

    const callSignature = (call: ListedCall) => {
      const fn = definitionOf(call)
      return fn ? formatSignature(fn, call.arguments || {}) : 'Missing function'
    }

    const callParameters = (call: ListedCall) => {
      const fn = definitionOf(call)
      // Only shown for calls whose function exists
      return fn ? signatureParameters(fn, call.arguments || {}) : []
    }

    const hasValue = (call: ListedCall, parameterIndex: number) => {
      const parameter = definitionOf(call)?.parameters[parameterIndex]
      if (!parameter) return false
      const value = (call.arguments || {})[parameter.name]
      return typeof value === 'string' && value !== ''
    }

    const isEditingArguments = (call: ListedCall) =>
      !!props.argumentEditor &&
      props.argumentEditor.callId === call._uiId &&
      (definitionOf(call)?.parameters.length ?? 0) > 0

    const onInsertFunction = (functionId: string) => emit('insert-function', functionId)

    const lineCount = (call: ListedCall) => {
      const fn = definitionOf(call)
      return fn ? fn.steps.length : 0
    }

    const functionName = (functionId: string | undefined) => {
      if (functionId === undefined) return 'function'
      const fn = functionsById.value.get(functionId)
      return fn ? fn.name : 'function'
    }

    // The lines under a call, including the lines of functions it calls,
    // numbered N.x, N.x.y, …, with `$name` replaced by the call's values
    const callRows = (call: ListedCall, label: string | number, depth = 0): CallRow[] => {
      const fn = definitionOf(call)
      if (!fn || depth >= MAX_NESTING) return []
      const rows: CallRow[] = []
      fn.steps.forEach((definitionStep, index) => {
        const step = bindArguments(definitionStep, fn, call.arguments || {})
        const childLabel = `${label}.${index + 1}`
        const key = `${call._uiId || call.id}:${childLabel}`
        if (!isFunctionItem(step)) {
          rows.push({ key, depth, text: props.stepText(step, childLabel) })
          return
        }
        rows.push({ key, depth, isCall: true, text: `${childLabel}. ${callSignature(step)}` })
        rows.push(...callRows({ ...step, _uiId: key }, childLabel, depth + 1))
      })
      return rows
    }

    const isSuggested = (index: number) =>
      !!props.suggestion && index >= props.suggestion.start && index <= props.suggestion.end

    const suggestionText = computed(() => {
      const current = props.suggestion
      if (!current) return ''
      const range =
        current.start === current.end
          ? `Line ${current.start + 1}`
          : `Lines ${current.start + 1}–${current.end + 1}`
      if (current.kind === 'match') {
        return `${range} repeat ${functionName(current.functionId)}. Use it here?`
      }
      if (current.kind === 'wrap') {
        const names = (current.functionIds || []).map(functionName).join(' → ')
        return `${names} appear together ${current.count} times. Wrap them in one function?`
      }
      return `${range} look like a form. Turn them into a function?`
    })

    const renamingId = ref<string | null>(null)
    const renameValue = ref('')
    const renameInvalid = ref(false)
    const renameInput = ref<HTMLInputElement | HTMLInputElement[] | null>(null)

    const startRename = async (item: UiCall) => {
      const fn = definitionOf(item)
      if (!fn) return
      renamingId.value = item._uiId
      renameValue.value = fn.name
      renameInvalid.value = false
      await nextTick()
      // ref inside v-for resolves to an array
      const input = Array.isArray(renameInput.value) ? renameInput.value[0] : renameInput.value
      if (input) {
        input.focus()
        input.select()
      }
    }

    const cancelRename = () => {
      renamingId.value = null
    }

    const commitRename = () => {
      if (!renamingId.value) return
      const name = renameValue.value.trim()
      if (!isValidIdentifier(name)) {
        renameInvalid.value = true
        return
      }
      emit('rename-function', renamingId.value, name)
      renamingId.value = null
    }

    // Blur commits a valid name and discards an invalid one
    const onRenameBlur = () => {
      if (!renamingId.value) return
      if (isValidIdentifier(renameValue.value.trim())) commitRename()
      else cancelRename()
    }

    // Shift-click would otherwise extend the page's text selection
    const preventShiftTextSelection = (event: MouseEvent) => {
      if (event.shiftKey) event.preventDefault()
    }

    return {
      preventShiftTextSelection,
      renamingId,
      renameValue,
      renameInvalid,
      renameInput,
      startRename,
      cancelRename,
      commitRename,
      onRenameBlur,
      isFunctionItem,
      definitionOf,
      callParameters,
      hasValue,
      isEditingArguments,
      onInsertFunction,
      callSignature,
      lineCount,
      functionName,
      callRows,
      isSuggested,
      suggestionText,
    }
  },
})
</script>
