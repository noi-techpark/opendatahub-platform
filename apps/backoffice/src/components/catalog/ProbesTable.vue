<script setup lang="ts">
import {
  DataTable,
  StatusIndicator,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Probe } from '../../api/types.ts'
import { probeReachable } from '../../catalog/labels.ts'
import { useRunFormat } from '../pipelines/use-run-format.ts'

const props = defineProps<{ probes: Probe[] }>()

const { t } = useMessages()
const { dateTime, duration } = useRunFormat()
const area = 'backoffice.pipelines.panels.probes'

const columns = computed<DataTableColumn[]>(() => [
  { key: 'time', label: t(`${area}.time`), mobile: 'title' },
  { key: 'status', label: t(`${area}.status`), mobile: 'field' },
  { key: 'latency', label: t(`${area}.latency`), mobile: 'field' },
  { key: 'auth', label: t(`${area}.auth`), mobile: 'field' },
  { key: 'rateLimit', label: t(`${area}.rateLimit`), mobile: 'field' },
  { key: 'error', label: t(`${area}.error`), mobile: 'field' },
])
const rows = computed(() =>
  props.probes.map((probe) => ({
    id: probe.at,
    probe,
    time: dateTime(probe.at),
    status: probe.statusCode,
    latency: duration(probe.latencyMs),
    auth: probe.authDetected ? t(`${area}.yes`) : t(`${area}.no`),
    rateLimit: '',
    error: probe.error ?? '',
  })),
)
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="rows"
    row-key="id"
    :caption="t(`${area}.caption`)"
    min-width="min-w-[48rem]"
    dense
  >
    <template #cell-status="{ row }">
      <StatusIndicator :tone="probeReachable(row.probe) ? 'success' : 'danger'">
        {{ row.probe.statusCode ?? t(`${area}.noAnswer`) }}
      </StatusIndicator>
    </template>
    <template #cell-latency="{ row }">
      <span class="font-mono tabular-nums">{{ row.latency }}</span>
    </template>
    <template #cell-rateLimit="{ row }">
      <template v-if="row.probe.rateLimit">
        {{
          t(`${area}.left`, {
            remaining: row.probe.rateLimit.remaining ?? t(`${area}.unknown`),
            limit: row.probe.rateLimit.limit ?? t(`${area}.unknown`),
          })
        }}
      </template>
      <span v-else class="text-ink-muted">{{ t(`${area}.none`) }}</span>
    </template>
    <template #cell-error="{ row }">
      <span v-if="row.probe.error" class="text-danger break-words">{{
        row.probe.error
      }}</span>
    </template>
  </DataTable>
</template>
