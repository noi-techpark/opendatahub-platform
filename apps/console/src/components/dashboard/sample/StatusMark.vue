<script setup lang="ts">
import { CircleCheck, TriangleAlert } from '@lucide/vue'

defineProps<{ tone: 'ok' | 'attention' }>()
</script>

<template>
  <CircleCheck
    v-if="tone === 'ok'"
    class="text-success size-4 shrink-0"
    aria-hidden="true"
  />
  <TriangleAlert
    v-else
    class="text-warning size-4 shrink-0"
    aria-hidden="true"
  />
</template>
