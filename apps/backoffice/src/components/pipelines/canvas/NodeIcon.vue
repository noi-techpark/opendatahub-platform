<script setup lang="ts">
import { computed } from 'vue'
import type { StepArea } from './types.ts'

const props = withDefaults(
  defineProps<{ area: StepArea | 'trigger'; size?: number }>(),
  { size: 20 },
)

const paths: Record<StepArea | 'trigger', string> = {
  fetch:
    'M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 14.5v1A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-1',
  read: 'M4 7h11m0 0-3-3m3 3-3 3M16 13H5m0 0 3-3m-3 3 3 3',
  query:
    'M4 5.5C4 4.1 6.7 3 10 3s6 1.1 6 2.5S13.3 8 10 8 4 6.9 4 5.5ZM4 5.5v4C4 10.9 6.7 12 10 12s6-1.1 6-2.5v-4M4 9.5v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4',
  geo: 'M10 17s5-4.4 5-8.5a5 5 0 0 0-10 0C5 12.6 10 17 10 17Zm0-6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  catalog:
    'M5 3.5h7.5L15.5 6.5V16a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5ZM7.5 10h5M7.5 13h5',
  script: 'M7.5 6 3.5 10l4 4M12.5 6l4 4-4 4',
  go: 'M6 6h8v8H6V6Zm2.5-3v3m3-3v3m-3 8v3m3-3v3M3 8.5h3m-3 3h3m8-3h3m-3 3h3',
  builtin: 'M10 2.8 16 6v8l-6 3.2L4 14V6l6-3.2ZM4 6l6 3.2L16 6M10 9.2v8',
  trigger: 'M10.8 2.5 4.5 11h4.2l-.9 6.5L15.5 8.5h-4.2l-.5-6Z',
}

const tones: Record<StepArea | 'trigger', string> = {
  fetch: 'bg-surface-muted text-ink',
  read: 'bg-surface-muted text-ink',
  query: 'bg-surface-muted text-ink',
  geo: 'bg-success-soft text-success',
  catalog: 'bg-warning-soft text-warning',
  script: 'bg-success-soft text-success',
  go: 'bg-surface-sunken text-ink',
  builtin: 'bg-surface-sunken text-ink',
  trigger: 'bg-warning-soft text-warning',
}

const box = computed(() => `${props.size + 16}px`)
</script>

<template>
  <span
    class="node-icon rounded-control inline-flex shrink-0 items-center justify-center"
    :class="tones[area]"
    :style="{ width: box, height: box }"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 20 20"
      :width="size"
      :height="size"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path :d="paths[area]" />
    </svg>
  </span>
</template>
