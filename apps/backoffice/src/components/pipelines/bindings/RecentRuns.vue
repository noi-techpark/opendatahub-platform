<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { FlowRun } from '../../../composables/engine-types.ts'
import { elapsed, runLink, triggerKeys } from '../engine.ts'
import RunStatus from '../RunStatus.vue'
import { useTimes } from './times.ts'

const props = defineProps<{ runs: FlowRun[] }>()

const { t } = useMessages()
const { when } = useTimes()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'flow',
    label: t('backoffice.pipelines.bindings.recent.flow'),
    mobile: 'title',
  },
  { key: 'status', label: t('backoffice.pipelines.bindings.recent.status') },
  { key: 'trigger', label: t('backoffice.pipelines.bindings.recent.trigger') },
  { key: 'queued', label: t('backoffice.pipelines.bindings.recent.queued') },
  { key: 'took', label: t('backoffice.pipelines.bindings.recent.took') },
])
const rows = computed(() =>
  props.runs.map((run) => ({
    ...run,
    queued: when(run.queuedAt),
    took: elapsed(run.startedAt, run.finishedAt),
  })),
)
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="rows"
    row-key="id"
    :caption="t('backoffice.pipelines.bindings.recent.caption')"
    :actions-label="t('backoffice.pipelines.bindings.actions')"
  >
    <template #cell-flow="{ row }">
      <RouterLink
        :to="runLink(row.id)"
        class="font-mono font-semibold underline"
        :aria-label="
          t('backoffice.pipelines.bindings.recent.details', {
            flow: row.flow,
            queued: row.queued,
          })
        "
      >
        {{ row.flow }}
      </RouterLink>
    </template>
    <template #cell-status="{ row }">
      <RunStatus :status="row.status" />
    </template>
    <template #cell-trigger="{ row }">
      {{ t(triggerKeys[row.trigger]) }}
    </template>
  </DataTable>
</template>
