<script setup lang="ts">
import { SegmentedControl } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { ViewMode } from './schema.ts'

const props = defineProps<{ label: string; modes?: ViewMode[] }>()
const mode = defineModel<ViewMode>({ required: true })

const { t } = useMessages()

const names = {
  schema: 'backoffice.pipelines.ndv.view.schema',
  table: 'backoffice.pipelines.ndv.view.table',
  json: 'backoffice.pipelines.ndv.view.json',
} as const satisfies Record<ViewMode, MessageKey>

const options = computed(() =>
  (props.modes ?? (['schema', 'table', 'json'] as ViewMode[])).map((item) => ({
    value: item,
    label: t(names[item]),
  })),
)
</script>

<template>
  <SegmentedControl
    :model-value="mode"
    :options="options"
    size="sm"
    :aria-label="label"
    @update:model-value="mode = $event as ViewMode"
  />
</template>
