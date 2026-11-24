<script setup lang="ts">
import { computed } from 'vue'
import type { ValueType } from '../../../flowdoc/index.ts'
import { glyphShapes, socketKind } from './type-style.ts'

const props = withDefaults(
  defineProps<{
    type?: ValueType
    // The neutral shape of the run-order sockets.
    order?: boolean
    filled?: boolean
    size?: number
  }>(),
  { type: undefined, order: false, filled: true, size: 14 },
)

const kind = computed(() => (props.order ? 'order' : socketKind(props.type)))
</script>

<template>
  <svg
    class="socket-glyph"
    :class="`socket-glyph-${kind}`"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    aria-hidden="true"
    focusable="false"
  >
    <path
      :d="glyphShapes[kind]"
      :fill="filled ? 'currentColor' : 'rgb(var(--color-surface))'"
      stroke="currentColor"
      stroke-width="2.6"
      stroke-linejoin="round"
    />
  </svg>
</template>

<style>
.socket-glyph {
  color: rgb(var(--color-chart-3));
  flex-shrink: 0;
}
.socket-glyph-file {
  color: rgb(var(--color-chart-8));
}
.socket-glyph-list {
  color: rgb(var(--color-chart-6));
}
.socket-glyph-object {
  color: rgb(var(--color-chart-7));
}
.socket-glyph-string {
  color: rgb(var(--color-chart-3));
}
.socket-glyph-number {
  color: rgb(var(--color-chart-4));
}
.socket-glyph-boolean {
  color: rgb(var(--color-chart-5));
}
.socket-glyph-order {
  color: rgb(var(--color-line-strong));
}
</style>
