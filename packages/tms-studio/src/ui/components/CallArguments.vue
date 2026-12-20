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
  <div
    ref="root"
    class="call-arguments"
    role="group"
    :aria-label="`Values for ${fn.name}`"
    @mousedown="keepFocusInside"
    @focusout="onFocusOut"
  >
    <div
      v-for="(parameter, index) in fn.parameters"
      :key="parameter.name"
      class="call-argument"
      :class="{ invalid: !!errors[index], missing: !draft[index] }"
    >
      <label class="call-argument-label" :for="inputId(index)">
        <span class="call-argument-name">{{ parameter.name }}</span>
        <span class="call-argument-type">{{ parameter.type || 'any' }}</span>
      </label>
      <select
        v-if="inputFor(parameter).kind === 'boolean'"
        :id="inputId(index)"
        :ref="el => setInput(index, el)"
        class="modal-input call-argument-input"
        :value="draft[index]"
        @change="setValue(index, ($event.target as HTMLSelectElement).value)"
        @keydown="onKeydown(index, $event)"
      >
        <option value=""></option>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
      <input
        v-else
        :id="inputId(index)"
        :ref="el => setInput(index, el)"
        class="modal-input call-argument-input"
        :type="inputFor(parameter).inputType"
        :inputmode="inputFor(parameter).inputMode || undefined"
        :placeholder="inputFor(parameter).placeholder"
        :value="draft[index]"
        autocomplete="off"
        spellcheck="false"
        @input="onInput(index, $event)"
        @keydown="onKeydown(index, $event)"
      />
      <div v-if="errors[index]" class="call-argument-error" role="alert">{{ errors[index] }}</div>
    </div>
    <div class="call-arguments-hint">
      Tab or Enter: next value · Shift+Tab: back · Esc: cancel
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, nextTick, onMounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import type { CallArguments, FunctionDefinition, FunctionParameter } from '../../common/types'
import {
  isPartialParameterValue,
  nextParameterIndex,
  parameterInput,
  parameterValueError,
} from '../utils/parameter-values'

let instanceCount = 0

/**
 * Inline inputs for a function call's parameter values (TMD-14). Tab or Enter
 * moves to the next parameter until every one has a value; leaving the
 * inputs saves, Escape cancels.
 */
export default defineComponent({
  emits: {
    save: (_args: CallArguments) => true,
    cancel: () => true,
  },
  props: {
    // the called definition
    fn: { type: Object as PropType<FunctionDefinition>, required: true },
    // the call's current values, by parameter name
    values: { type: Object as PropType<CallArguments>, default: () => ({}) },
    // the parameter that gets the cursor
    focusIndex: { type: Number, default: 0 },
  },
  setup(props, { emit }) {
    const root = ref<HTMLElement | null>(null)
    // by parameter index; template refs in v-for don't keep their order
    const inputs: Array<HTMLInputElement | HTMLSelectElement | null> = []
    const setInput = (index: number, el: unknown) => {
      inputs[index] = el as HTMLInputElement | HTMLSelectElement | null
    }
    const instance = instanceCount++
    const valueOf = (parameter: FunctionParameter) =>
      typeof props.values[parameter.name] === 'string' ? props.values[parameter.name] : ''
    const draft = ref<string[]>(props.fn.parameters.map(valueOf))
    const errors = ref<string[]>(props.fn.parameters.map(() => ''))
    let finished = false

    const inputId = (index: number) => `call-argument-${instance}-${index}`
    const inputFor = (parameter: FunctionParameter) => parameterInput(parameter.type)

    const focus = async (index: number) => {
      await nextTick()
      const input = inputs[index]
      if (!input) return
      input.focus()
      if (input instanceof HTMLInputElement && input.type === 'text') input.select()
    }

    const setValue = (index: number, value: string) => {
      draft.value[index] = value
      errors.value[index] = ''
    }

    // Rejects keystrokes and pastes the type can't accept, keeping the caret
    const onInput = (index: number, event: Event) => {
      const input = event.target as HTMLInputElement
      const type = props.fn.parameters[index].type
      if (isPartialParameterValue(type, input.value)) {
        setValue(index, input.value)
        return
      }
      const caret = (input.selectionStart ?? 0) - (input.value.length - draft.value[index].length)
      input.value = draft.value[index]
      if (input.type === 'text') input.setSelectionRange(Math.max(caret, 0), Math.max(caret, 0))
    }

    // Date pickers report an incomplete date as ''; read what they show
    const currentValue = (index: number) => {
      const input = inputs[index]
      return input ? input.value : draft.value[index]
    }

    const checkValue = (index: number) => {
      const value = currentValue(index)
      draft.value[index] = value
      const error = parameterValueError(props.fn.parameters[index].type, value)
      errors.value[index] = error
      return !error
    }

    // Values that fit their type; anything else keeps the call's old value
    const result = () => {
      const args: CallArguments = {}
      props.fn.parameters.forEach((parameter, index) => {
        const value = parameterValueError(parameter.type, draft.value[index])
          ? valueOf(parameter)
          : draft.value[index]
        if (value !== '') args[parameter.name] = value
      })
      return args
    }

    const finish = () => {
      if (finished) return
      finished = true
      emit('save', result())
    }

    const cancel = () => {
      if (finished) return
      finished = true
      emit('cancel')
    }

    const onKeydown = (index: number, event: KeyboardEvent) => {
      if (event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancel()
        return
      }
      if (event.key === 'Tab' && event.shiftKey) {
        event.preventDefault()
        if (index > 0) focus(index - 1)
        return
      }
      // Enter covers the main and numpad keys
      if (event.key !== 'Tab' && event.key !== 'Enter') return
      event.preventDefault()
      if (!checkValue(index)) return
      const next = nextParameterIndex(draft.value, index)
      if (next === -1) finish()
      else focus(next)
    }

    // Clicking the panel's labels and padding must not count as leaving it
    const keepFocusInside = (event: MouseEvent) => {
      const target = event.target as Element
      if (target.closest('input, select')) return
      event.preventDefault()
      const label = target.closest('label')
      if (label) {
        const index = inputs.findIndex(input => input && input.id === label.htmlFor)
        if (index >= 0) focus(index)
      }
    }

    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null
      if (next && root.value && root.value.contains(next)) return
      props.fn.parameters.forEach((parameter, index) => checkValue(index))
      finish()
    }

    watch(
      () => props.focusIndex,
      index => focus(index)
    )

    onMounted(() => focus(props.focusIndex))

    return {
      root,
      draft,
      errors,
      inputId,
      inputFor,
      setInput,
      setValue,
      onInput,
      onKeydown,
      keepFocusInside,
      onFocusOut,
    }
  },
})
</script>
