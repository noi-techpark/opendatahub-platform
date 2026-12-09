<script setup lang="ts">
defineProps<{
  /** Utility classes of the line's stroke colour. */
  stroke: string
  /** The line's dashes, which tell it from the others without its colour. */
  dash?: string
}>()
</script>

<template>
  <svg class="h-1 w-4 shrink-0 overflow-visible" aria-hidden="true">
    <line
      x1="0"
      x2="16"
      y1="2"
      y2="2"
      :class="stroke"
      stroke-width="2"
      :stroke-dasharray="dash"
    />
  </svg>
</template>
