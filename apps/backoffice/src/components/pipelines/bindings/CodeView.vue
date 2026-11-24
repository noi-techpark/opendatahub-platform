<script setup lang="ts">
defineProps<{ text: string; label: string }>()
</script>

<template>
  <pre
    class="border-line bg-surface-muted rounded-control text-body-sm max-h-[32rem] overflow-auto border p-3"
    tabindex="0"
    role="region"
    :aria-label="label"
  ><code>{{ text }}</code></pre>
</template>
