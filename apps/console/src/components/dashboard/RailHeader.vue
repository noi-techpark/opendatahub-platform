<script setup lang="ts">
defineProps<{
  /** Gives the heading an id for the panel's name and for the focus that follows a widget being put in. */
  id: string
}>()
</script>

<template>
  <div class="flex items-start gap-1">
    <slot name="leading" />
    <div class="min-w-0 flex-1 pt-1">
      <h2
        :id="id"
        tabindex="-1"
        class="text-heading line-clamp-2 leading-snug outline-none"
      >
        <slot />
      </h2>
      <div
        v-if="$slots.source"
        class="text-body-sm text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"
      >
        <slot name="source" />
      </div>
    </div>
    <div class="flex shrink-0 items-center">
      <slot name="actions" />
    </div>
  </div>
</template>
