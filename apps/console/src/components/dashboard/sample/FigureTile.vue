<script setup lang="ts">
import TrendLine from './TrendLine.vue'

defineProps<{
  /** The figure, worded. */
  value: string
  /** A trend drawn under the figure. */
  trend?: readonly number[]
  /** Share of a limit used, 0 to 100, drawn as a meter under the figure; needs `meterLabel`. */
  meter?: number
  meterLabel?: string
}>()
</script>

<template>
  <div class="flex h-full flex-col gap-1 px-4 pb-3 pt-3">
    <p class="text-display tabular-nums">{{ value }}</p>
    <p
      class="text-body-sm text-ink-muted flex flex-wrap items-center gap-x-1.5"
    >
      <slot />
    </p>
    <TrendLine v-if="trend" :values="trend" class="mt-auto" />
    <div
      v-else-if="meter !== undefined"
      role="meter"
      :aria-label="meterLabel"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="meter"
      class="bg-surface-muted mt-auto h-2 overflow-hidden rounded-full"
    >
      <div
        class="bg-accent h-full rounded-r-full"
        :style="{ width: `${meter}%` }"
      />
    </div>
  </div>
</template>
