<script setup lang="ts">
import { DataTable, Tag, type DataTableColumn } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { DatabasePool } from '../../../composables/engine-types.ts'
import { useQueueFormat } from './use-queue-format.ts'

const props = defineProps<{ pools: DatabasePool[] }>()

const { t } = useMessages()
const { number, seconds } = useQueueFormat()
const area = 'backoffice.pipelines.queues.database'

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'pool',
    label: t(`${area}.columns.pool`),
    mobile: 'title',
    class: 'w-[34%]',
  },
  { key: 'inUse', label: t(`${area}.columns.inUse`), mobile: 'field' },
  { key: 'idle', label: t(`${area}.columns.idle`), mobile: 'hidden' },
  { key: 'waited', label: t(`${area}.columns.waited`), mobile: 'field' },
  { key: 'wait', label: t(`${area}.columns.wait`), mobile: 'meta' },
])
const rows = computed(() =>
  props.pools.map((pool) => ({
    ...pool,
    inUse: t(`${area}.inUseOf`, {
      acquired: number(pool.acquired),
      max: number(pool.max),
    }),
    idle: number(pool.idle),
    waited: number(pool.waitedAcquires),
    wait: seconds(pool.acquireWaitSeconds),
    full: pool.acquired >= pool.max,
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
    <template #cell-inUse="{ row }">
      <span :class="{ 'font-bold': row.full }">{{ row.inUse }}</span>
      <Tag v-if="row.full" tone="warning" class="ml-2">
        {{ t(`${area}.full`) }}
      </Tag>
    </template>
  </DataTable>
</template>
