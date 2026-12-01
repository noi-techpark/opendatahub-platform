<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { StepPoolQueue } from '../../../composables/engine-types.ts'
import { useQueueFormat } from './use-queue-format.ts'

const props = defineProps<{ pools: StepPoolQueue[] }>()

const { t } = useMessages()
const { number, dateTime, age } = useQueueFormat()
const area = 'backoffice.pipelines.queues.steps'

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'pool',
    label: t(`${area}.columns.pool`),
    mobile: 'title',
    class: 'w-[26%]',
  },
  { key: 'queued', label: t(`${area}.columns.queued`), mobile: 'field' },
  { key: 'running', label: t(`${area}.columns.running`), mobile: 'field' },
  { key: 'oldest', label: t(`${area}.columns.oldest`), mobile: 'meta' },
  {
    key: 'queue',
    label: t(`${area}.columns.queue`),
    mobile: 'hidden',
    class: 'w-[30%]',
  },
])
const rows = computed(() =>
  props.pools.map((pool) => ({
    ...pool,
    queued: number(pool.queued),
    running: number(pool.running),
    oldest: pool.oldestQueuedAt ? age(pool.oldestQueuedSeconds ?? 0) : '',
  })),
)
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="rows"
    row-key="pool"
    :caption="t(`${area}.caption`)"
    dense
  >
    <template #cell-pool="{ row }">
      <span class="font-semibold">{{ row.label }}</span>
      <span class="text-caption text-ink-muted block font-mono">
        {{ row.pool }}
      </span>
    </template>
    <template #cell-oldest="{ row }">
      <template v-if="row.oldestQueuedAt">
        {{ row.oldest }}
        <time
          :datetime="row.oldestQueuedAt"
          class="text-caption text-ink-muted block"
        >
          {{ dateTime(row.oldestQueuedAt) }}
        </time>
      </template>
      <span v-else class="text-ink-muted">
        {{ t('backoffice.pipelines.queues.totals.nothingQueued') }}
      </span>
    </template>
    <template #cell-queue="{ row }">
      <span class="break-all font-mono">{{ row.queue }}</span>
    </template>
  </DataTable>
</template>
