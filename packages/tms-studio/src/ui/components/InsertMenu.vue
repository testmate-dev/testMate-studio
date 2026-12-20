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
  <div ref="root" class="insert-menu" @keydown.esc.prevent.stop="close">
    <button
      class="insert-button"
      type="button"
      title="Insert a line or function"
      aria-haspopup="menu"
      :aria-expanded="view !== null"
      @click="toggle"
      v-html="icons.plus"
    ></button>

    <div v-if="view === 'menu'" class="insert-dropdown" role="menu">
      <button
        class="insert-option"
        type="button"
        role="menuitem"
        disabled
        title="Coming once recorded lines can be edited (TMD-13)"
      >
        New line <span class="insert-option-note">coming soon</span>
      </button>
      <button
        ref="functionOption"
        class="insert-option"
        type="button"
        role="menuitem"
        @click="showFunctions"
      >
        Function
      </button>
    </div>

    <div v-else-if="view === 'functions'" class="insert-dropdown insert-functions">
      <input
        ref="searchInput"
        v-model="query"
        class="modal-input insert-search"
        placeholder="Search functions"
        aria-label="Search functions"
        autocomplete="off"
        spellcheck="false"
        role="combobox"
        aria-autocomplete="list"
        :aria-activedescendant="matches.length ? optionId(activeIndex) : undefined"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="choose(activeIndex)"
      />
      <div v-if="functions.length === 0" class="insert-empty">
        No functions in this recording yet. Select lines and use f(x) to create one.
      </div>
      <div v-else-if="matches.length === 0" class="insert-empty">No functions match.</div>
      <ul v-else ref="list" class="insert-function-list" role="listbox">
        <li
          v-for="(fn, index) in matches"
          :id="optionId(index)"
          :key="fn.id"
          class="insert-function"
          :class="{ active: index === activeIndex }"
          role="option"
          :aria-selected="index === activeIndex"
          @mousedown.prevent
          @mouseenter="activeIndex = index"
          @click="choose(index)"
        >
          <div class="insert-function-signature">{{ signature(fn) }}</div>
          <div v-if="fn.description" class="insert-function-description">
            {{ fn.description }}
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onUnmounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import { formatSignature } from '../utils/function-utils'
import type { FunctionDefinition } from '../../common/types'
import type { Icons } from '../types'

/**
 * The green + under the steps (TMD-14): New line (not available yet) or
 * Function, which lists the recording's functions to insert one.
 */
export default defineComponent({
  emits: {
    'insert-function': (_functionId: string) => true,
  },
  props: {
    functions: { type: Array as PropType<FunctionDefinition[]>, default: () => [] },
    icons: { type: Object as PropType<Icons>, required: true },
  },
  setup(props, { emit }) {
    const root = ref<HTMLElement | null>(null)
    const searchInput = ref<HTMLInputElement | null>(null)
    const functionOption = ref<HTMLElement | null>(null)
    const list = ref<HTMLElement | null>(null)
    // null (closed), 'menu' or 'functions'
    const view = ref<'menu' | 'functions' | null>(null)
    const query = ref('')
    const activeIndex = ref(0)

    const matches = computed(() => {
      const text = query.value.trim().toLowerCase()
      const sorted = props.functions.slice().sort((a, b) => a.name.localeCompare(b.name))
      if (!text) return sorted
      // Names that start with the text first, then names that contain it
      return [
        ...sorted.filter(fn => fn.name.toLowerCase().startsWith(text)),
        ...sorted.filter(
          fn => !fn.name.toLowerCase().startsWith(text) && fn.name.toLowerCase().includes(text)
        ),
      ]
    })

    watch(matches, () => {
      activeIndex.value = 0
    })

    const signature = (fn: FunctionDefinition) => formatSignature(fn, {})
    const optionId = (index: number) => `insert-function-${index}`

    const scrollIntoView = async () => {
      await nextTick()
      if (root.value) root.value.scrollIntoView({ block: 'nearest' })
    }

    const onOutsideMouseDown = (event: MouseEvent) => {
      if (root.value && !root.value.contains(event.target as Node)) close()
    }

    const open = async (nextView: 'menu' | 'functions') => {
      if (view.value === null) document.addEventListener('mousedown', onOutsideMouseDown)
      view.value = nextView
      await scrollIntoView()
    }

    const close = () => {
      view.value = null
      query.value = ''
      document.removeEventListener('mousedown', onOutsideMouseDown)
    }

    const toggle = async () => {
      if (view.value !== null) {
        close()
        return
      }
      await open('menu')
      if (functionOption.value) functionOption.value.focus()
    }

    const showFunctions = async () => {
      query.value = ''
      activeIndex.value = 0
      await open('functions')
      if (searchInput.value) searchInput.value.focus()
    }

    const move = async (delta: number) => {
      const count = matches.value.length
      if (!count) return
      activeIndex.value = (activeIndex.value + delta + count) % count
      await nextTick()
      const option = list.value && list.value.children[activeIndex.value]
      if (option) option.scrollIntoView({ block: 'nearest' })
    }

    const choose = (index: number) => {
      const fn = matches.value[index]
      if (!fn) return
      close()
      emit('insert-function', fn.id)
    }

    onUnmounted(() => document.removeEventListener('mousedown', onOutsideMouseDown))

    return {
      root,
      searchInput,
      functionOption,
      list,
      view,
      query,
      activeIndex,
      matches,
      signature,
      optionId,
      toggle,
      close,
      showFunctions,
      move,
      choose,
    }
  },
})
</script>
