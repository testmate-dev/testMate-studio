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
  <div class="actions">
    <button class="primary" :disabled="isRecording" @click="$emit('record')">Record</button>
    <button class="pause" :disabled="!isRecording" @click="$emit('pause-toggle')">
      {{ isPaused ? 'Resume' : 'Pause' }}
    </button>
    <button class="stop" :disabled="!isRecording" @click="$emit('stop')">Stop</button>
    <button @click="$emit('clear')">Clear</button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  emits: ['record', 'pause-toggle', 'stop', 'clear'],
  props: {
    isRecording: { type: Boolean, required: true },
    isPaused: { type: Boolean, required: true },
  },
})
</script>
