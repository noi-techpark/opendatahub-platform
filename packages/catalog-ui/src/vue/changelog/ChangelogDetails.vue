<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { focusRing } from 'opendatahub-vue-design'

defineProps<{ label: string; open?: boolean }>()
</script>

<!-- A stand-in for the design system's missing disclosure component, the console's "Advanced" pattern
     (WidgetConfigure). The summary slot lets a row's meta line be the toggle, so a collapsed entry
     costs no extra line. -->
<template>
  <details class="group" :open="open">
    <summary
      :class="[
        'text-body-sm flex w-fit cursor-pointer list-none flex-wrap items-center gap-x-1 [&::-webkit-details-marker]:hidden',
        focusRing,
      ]"
    >
      <slot name="summary" />
      <span class="inline-flex items-center gap-0.5 font-semibold">
        <ChevronRight
          class="size-3.5 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        {{ label }}
      </span>
    </summary>
    <div class="border-line mb-1 mt-2 flex flex-col gap-3 border-l-2 pl-4">
      <slot />
    </div>
  </details>
</template>
