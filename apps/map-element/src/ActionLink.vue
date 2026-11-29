<script setup lang="ts">
import { focusRing } from 'opendatahub-vue-design'
import type { DetailAction } from '@opendatahub/catalog-ui'

defineProps<{ action: DetailAction }>()

const emit = defineEmits<{
  navigate: [action: DetailAction, event: MouseEvent]
}>()
</script>

<template>
  <a
    :href="action.href"
    target="_blank"
    rel="noopener noreferrer"
    :title="action.description"
    :data-action="action.kind"
    :class="[
      'text-body-sm inline-flex items-center gap-1.5 font-bold underline underline-offset-2',
      focusRing,
    ]"
    @click="emit('navigate', action, $event)"
  >
    <img
      v-if="action.icon"
      :src="action.icon"
      alt=""
      class="size-4"
      referrerpolicy="no-referrer"
      @error="($event.target as HTMLElement).remove()"
    />
    {{ action.label }}
  </a>
</template>
