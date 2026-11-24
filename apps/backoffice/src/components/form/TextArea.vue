<script setup lang="ts">
import { focusRing } from '@odh/design-system'

defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{ rows?: number; invalid?: boolean }>(), {
  rows: 3,
})

const model = defineModel<string>({ default: '' })
</script>

<template>
  <textarea
    v-model="model"
    v-bind="$attrs"
    :rows="rows"
    :aria-invalid="invalid ? true : undefined"
    :class="[
      'bg-surface text-ink text-body placeholder:text-ink-subtle rounded-control block w-full border px-2.5 py-2',
      'read-only:bg-surface-muted',
      invalid ? 'border-danger' : 'border-line',
      focusRing,
    ]"
  ></textarea>
</template>
