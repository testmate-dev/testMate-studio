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
  <div class="modal" :class="{ show }" aria-hidden="false">
    <div class="modal-backdrop" @click="$emit('cancel')"></div>
    <div
      class="modal-card function-modal"
      role="dialog"
      aria-labelledby="function-modal-title"
      @keydown.esc.prevent="$emit('cancel')"
    >
      <div id="function-modal-title" class="modal-title">
        {{ mode === 'edit' ? 'Edit Function' : 'Create Function' }}
      </div>
      <label class="modal-label" for="function-name">Name</label>
      <input
        id="function-name"
        ref="nameInput"
        v-model="name"
        class="modal-input"
        placeholder="login"
        autocomplete="off"
        @keydown.enter.prevent="save"
      />

      <label class="modal-label function-description-label" for="function-description">Description</label>
      <textarea
        id="function-description"
        v-model="description"
        class="modal-input function-description"
        rows="2"
        placeholder="What this function does (optional)"
      ></textarea>

      <div class="function-params-header">
        <span class="modal-label">Parameters</span>
        <button class="function-param-add" type="button" @click="addParameter">
          + Add parameter
        </button>
      </div>
      <div v-if="parameters.length === 0" class="function-params-empty">No parameters.</div>
      <div v-else class="function-param function-param-columns" aria-hidden="true">
        <span>Name</span>
        <span>Type</span>
      </div>
      <div v-for="(parameter, index) in parameters" :key="parameter.key" class="function-param">
        <input
          v-model="parameter.name"
          class="modal-input"
          autocomplete="off"
          :aria-label="`Parameter ${index + 1} name`"
          @keydown.enter.prevent="save"
        />
        <select
          v-model="parameter.type"
          class="modal-input"
          :aria-label="`Parameter ${index + 1} type`"
        >
          <option value="">any</option>
          <option v-for="type in typeOptions(parameter)" :key="type" :value="type">
            {{ type }}
          </option>
        </select>
        <button
          class="function-param-remove"
          type="button"
          :title="`Remove parameter ${index + 1}`"
          @click="removeParameter(index)"
          v-html="icons.close"
        ></button>
        <div v-if="parameter.link" class="function-param-hint">
          From line {{ parameter.link.lineLabel }}: {{ parameter.link.value }}
        </div>
        <div v-else-if="parameter.value" class="function-param-hint">
          Value: {{ parameter.value }}
        </div>
      </div>
      <div v-if="hasLinkedParameters" class="function-params-note">
        Linked lines will use <code>$name</code> in place of the recorded value. Remove a
        parameter to keep that line's value fixed.
      </div>

      <div v-if="note" class="function-params-note">{{ note }}</div>

      <ul v-if="errors.length" class="function-errors">
        <li v-for="error in errors" :key="error">{{ error }}</li>
      </ul>

      <div class="modal-actions">
        <button type="button" @click="$emit('cancel')">Cancel</button>
        <button class="primary" type="button" @click="save">
          {{ mode === 'edit' ? 'Save' : 'Create' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, ref, watch } from 'vue'
import type { PropType } from 'vue'
import { PARAMETER_TYPES, validateFunctionDraft } from '../utils/function-utils'
import type { FunctionModalValue, Icons, ModalParameter, ModalParameterLink } from '../types'

/** A parameter row being edited in the modal. */
interface ParameterRow {
  key: number
  name: string
  type: string
  link: ModalParameterLink | null
  originalName: string
  value: string
}

export default defineComponent({
  emits: {
    cancel: () => true,
    save: (_value: FunctionModalValue) => true,
  },
  props: {
    show: { type: Boolean, required: true },
    mode: { type: String as PropType<'create' | 'edit'>, default: 'create' },
    initialName: { type: String, default: '' },
    initialDescription: { type: String, default: '' },
    initialParameters: { type: Array as PropType<ModalParameter[]>, default: () => [] },
    // shown above the buttons, e.g. that an edit applies to every use
    note: { type: String, default: '' },
    // optional extra check of a valid draft; returns error messages
    validate: {
      type: Function as PropType<(value: FunctionModalValue) => string[]>,
      default: null,
    },
    icons: { type: Object as PropType<Icons>, required: true },
  },
  setup(props, { emit }) {
    const nameInput = ref<HTMLInputElement | null>(null)
    const name = ref('')
    const description = ref('')
    const parameters = ref<ParameterRow[]>([])
    const errors = ref<string[]>([])
    let parameterKey = 0

    // link: suggested from a line (create); originalName/value: existing
    // parameter (edit), so renames and removals can update the lines
    const toDraftParameter = (parameter: Partial<ModalParameter>): ParameterRow => ({
      key: parameterKey++,
      name: parameter.name || '',
      type: parameter.type || '',
      link: parameter.link || null,
      originalName: parameter.originalName || '',
      value: parameter.value || '',
    })

    const hasLinkedParameters = computed(() => parameters.value.some(p => p.link))

    // Keeps a type saved before it was in the list selectable when editing
    const typeOptions = (parameter: ParameterRow): readonly string[] =>
      parameter.type && !(PARAMETER_TYPES as readonly string[]).includes(parameter.type)
        ? [...PARAMETER_TYPES, parameter.type]
        : PARAMETER_TYPES

    const addParameter = () => {
      parameters.value.push(toDraftParameter({}))
    }

    const removeParameter = (index: number) => {
      parameters.value.splice(index, 1)
    }

    const save = () => {
      const result = validateFunctionDraft({
        name: name.value,
        description: description.value,
        parameters: parameters.value,
      })
      errors.value =
        result.errors.length === 0 && props.validate
          ? props.validate(result.value)
          : result.errors
      if (errors.value.length === 0) emit('save', result.value)
    }

    watch(
      () => props.show,
      async nextValue => {
        if (!nextValue) return
        name.value = props.initialName
        description.value = props.initialDescription
        parameters.value = props.initialParameters.map(toDraftParameter)
        errors.value = []
        await nextTick()
        if (nameInput.value) {
          nameInput.value.focus()
          nameInput.value.select()
        }
      }
    )

    return {
      nameInput,
      name,
      description,
      parameters,
      errors,
      typeOptions,
      hasLinkedParameters,
      addParameter,
      removeParameter,
      save,
    }
  },
})
</script>
