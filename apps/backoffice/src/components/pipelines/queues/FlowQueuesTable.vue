<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import type { FlowQueue } from '../../../composables/engine-types.ts'
import FlowQueueRow from './FlowQueueRow.vue'
import SortableHeader from './SortableHeader.vue'
import { queueKey, type QueueSort, type QueueSortKey } from './queues.ts'

defineProps<{ queues: FlowQueue[]; sort: QueueSort }>()
defineEmits<{ sort: [key: QueueSortKey] }>()

const { t } = useMessages()
const area = 'backoffice.pipelines.queues.flows'

const columns: { key: QueueSortKey; label: MessageKey }[] = [
  { key: 'flow', label: `${area}.columns.flow` },
  { key: 'running', label: `${area}.columns.running` },
  { key: 'queued', label: `${area}.columns.queued` },
  { key: 'oldest', label: `${area}.columns.oldest` },
  { key: 'state', label: `${area}.columns.state` },
  { key: 'ended15', label: `${area}.columns.ended15` },
  { key: 'ended60', label: `${area}.columns.ended60` },
  { key: 'failed', label: `${area}.columns.failed` },
  { key: 'wait', label: `${area}.columns.wait` },
  { key: 'duration', label: `${area}.columns.duration` },
]
</script>

<template>
  <div class="border-line rounded-control bg-surface overflow-x-auto border">
    <table class="text-body-sm w-full min-w-[64rem] border-collapse text-left">
      <caption class="sr-only">
        {{
          t(`${area}.caption`)
        }}
      </caption>
      <thead class="bg-surface-muted">
        <tr>
          <SortableHeader
            v-for="column in columns"
            :key="column.key"
            :label="t(column.label)"
            :order="sort.key === column.key ? sort.order : undefined"
            @sort="$emit('sort', column.key)"
          />
        </tr>
      </thead>
      <tbody>
        <FlowQueueRow
          v-for="queue in queues"
          :key="queueKey(queue)"
          :queue="queue"
        />
      </tbody>
    </table>
  </div>
</template>
