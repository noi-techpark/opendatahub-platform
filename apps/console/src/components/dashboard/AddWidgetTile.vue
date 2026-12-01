<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { focusRing } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

const emit = defineEmits<{
  add: []
}>()

const { t } = useMessages()
</script>

<template>
  <button
    type="button"
    :class="[
      'rounded-control border-accent/60 bg-accent/5 text-accent hover:bg-accent/10 flex min-h-40 w-full flex-col items-center justify-center gap-2 border-2 border-dashed p-4 sm:w-1/3',
      focusRing,
    ]"
    data-testid="add-widget-tile"
    @click="emit('add')"
  >
    <span
      class="bg-accent text-surface flex size-10 items-center justify-center rounded-full"
    >
      <Plus class="size-5" aria-hidden="true" />
    </span>
    <span class="text-body font-bold">{{ t('dashboard.grid.addTile') }}</span>
    <span class="text-body-sm text-ink-muted">{{
      t('dashboard.grid.addTileHint')
    }}</span>
  </button>
</template>
