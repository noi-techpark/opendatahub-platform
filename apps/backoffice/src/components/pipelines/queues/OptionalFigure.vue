<script setup lang="ts">
defineProps<{
  /** The figure as shown; empty when the engine gives none. */
  text: string
  /** Spoken in place of the dash drawn for a missing figure. */
  noneLabel: string
}>()
</script>

<template>
  <template v-if="text">{{ text }}</template>
  <template v-else>
    <span class="text-ink-muted" aria-hidden="true">–</span>
    <span class="sr-only">{{ noneLabel }}</span>
  </template>
</template>
