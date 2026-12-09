<script setup lang="ts">
import { computed } from 'vue'
import { pathOf, trendPoints } from '../../../format/chart.ts'

const props = defineProps<{ values: readonly number[] }>()

const HEIGHT = 28
const INSET = 3
const WIDTH = 100

const points = computed(() => trendPoints(props.values, WIDTH, HEIGHT, INSET))
const end = computed(() => points.value.at(-1))
</script>

<template>
  <div class="relative h-7 w-full shrink-0" aria-hidden="true">
    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      preserveAspectRatio="none"
      class="absolute inset-0 size-full overflow-visible"
    >
      <path
        :d="pathOf(points)"
        fill="none"
        class="stroke-accent"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <span
      v-if="end"
      class="bg-accent absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
      :style="{ left: `${end.x}%`, top: `${end.y}px` }"
    />
  </div>
</template>
