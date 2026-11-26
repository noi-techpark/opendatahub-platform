<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text: string }>()

// A text marks code with backticks, so every second part is code.
const parts = computed(() =>
  props.text.split('`').map((part, index) => ({ part, code: index % 2 === 1 })),
)
</script>

<template>
  <template v-for="(entry, index) in parts" :key="index"
    ><code
      v-if="entry.code"
      class="rounded-control bg-surface-muted text-caption inline-block px-2 py-0.5 font-mono"
      >{{ entry.part }}</code
    ><template v-else>{{ entry.part }}</template></template
  >
</template>
