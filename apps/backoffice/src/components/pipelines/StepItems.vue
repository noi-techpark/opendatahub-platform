<script setup lang="ts">
import {
  Button,
  DataTable,
  Tag,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { StepProgress, StepRun } from '../../composables/engine-types.ts'
import { stepProgress } from '../../composables/engine-progress.ts'
import StepStatus from './StepStatus.vue'
import {
  elapsed,
  itemRows,
  itemsSummary,
  progressLabel,
  runLink,
  shortId,
} from './engine.ts'

const props = defineProps<{
  stepId: string
  stepRuns: StepRun[]
  progress?: Record<string, StepProgress>
  selected?: number
  now?: number
}>()
defineEmits<{ select: [item: number] }>()

const { t } = useMessages()
const area = 'backoffice.pipelines.steps.itemList'

const rows = computed(() => itemRows(props.stepRuns, props.stepId))
const heading = computed(() => itemsSummary(rows.value, t))
const columns = computed<DataTableColumn[]>(() => [
  { key: 'item', label: t(`${area}.item`), mobile: 'title', class: 'w-24' },
  { key: 'status', label: t(`${area}.status`), mobile: 'field' },
  { key: 'attempt', label: t(`${area}.attempt`), mobile: 'field' },
  { key: 'time', label: t(`${area}.time`), mobile: 'field' },
  { key: 'detail', label: t(`${area}.detail`), mobile: 'field' },
])
const tableRows = computed(() =>
  rows.value.map((row) => ({
    id: String(row.item),
    row,
    item: row.item,
    status: row.status,
    attempt: row.attempt,
    time: elapsed(row.startedAt, row.finishedAt, props.now),
    detail: '',
  })),
)

function live(row: StepRun) {
  if (row.status !== 'running' || row.item === undefined) return undefined
  return (
    stepProgress(props.progress ?? {}, props.stepId, row.item) ?? row.progress
  )
}
</script>

<template>
  <section
    v-if="rows.length"
    :aria-label="t(`${area}.aria`, { id: stepId })"
    class="flex flex-col gap-2"
    data-testid="step-items"
  >
    <h3 class="text-body-lg font-bold">{{ t(`${area}.heading`) }}</h3>
    <p class="text-ink-muted text-body-sm" data-testid="items-summary">
      {{ heading }}
    </p>
    <DataTable
      :columns="columns"
      :rows="tableRows"
      row-key="id"
      :caption="t(`${area}.caption`, { id: stepId })"
      min-width="min-w-[36rem]"
      dense
    >
      <template #cell-item="{ row }">
        <span
          :data-item="row.item"
          class="rounded-control inline-block px-1.5"
          :class="row.item === selected ? 'ring-ink ring-1' : ''"
        >
          <Button
            variant="link"
            class="font-mono font-bold"
            :aria-pressed="row.item === selected"
            :aria-label="t(`${area}.showItem`, { item: row.item })"
            @click="$emit('select', row.item!)"
          >
            {{ row.item }}
          </Button>
        </span>
      </template>
      <template #cell-status="{ row }">
        <span class="flex flex-wrap items-center gap-1">
          <StepStatus :status="row.row.status" />
          <Tag v-if="row.row.reusedFrom" tone="outline">
            {{ t('backoffice.pipelines.steps.reused') }}
          </Tag>
        </span>
      </template>
      <template #cell-attempt="{ row }">
        <span class="text-ink-muted">
          <template v-if="row.row.reusedFrom">{{
            t(`${area}.reused`)
          }}</template>
          <template v-else-if="row.row.attempt">
            {{
              t(`${area}.attemptOf`, {
                attempt: row.row.attempt,
                max: row.row.maxAttempts,
              })
            }}
          </template>
        </span>
      </template>
      <template #cell-detail="{ row }">
        <span v-if="row.row.error" class="text-danger break-words">
          {{ row.row.error.message }}
        </span>
        <span v-else-if="row.row.skipReason" class="text-ink-muted">
          {{
            t('backoffice.pipelines.steps.skipped', {
              reason: row.row.skipReason,
            })
          }}
        </span>
        <span v-else-if="live(row.row)" class="text-ink-muted">
          {{ progressLabel(live(row.row)!, t) }}
        </span>
        <RouterLink
          v-else-if="row.row.reusedFrom"
          :to="runLink(row.row.reusedFrom.runId)"
          class="text-caption underline"
        >
          {{
            t('backoffice.pipelines.steps.fromRun', {
              id: shortId(row.row.reusedFrom.runId),
            })
          }}
        </RouterLink>
      </template>
    </DataTable>
  </section>
</template>
