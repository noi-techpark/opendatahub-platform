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
import type { FlowRun } from '../../composables/engine-types.ts'
import { useRoles } from '../../composables/use-roles.ts'
import {
  elapsed,
  runActions,
  runLink,
  runTargetOf,
  shortId,
  stepsDoneText,
  triggerKeys,
} from './engine.ts'
import RunStatus from './RunStatus.vue'
import { useRunFormat } from './use-run-format.ts'

const props = withDefaults(
  defineProps<{ runs: FlowRun[]; dismissable?: boolean }>(),
  { dismissable: true },
)
defineEmits<{ dismiss: [run: FlowRun] }>()

const { t } = useMessages()
const { can } = useRoles()
const { dateTime } = useRunFormat()
const area = 'backoffice.pipelines.runs.table'

const columns = computed<DataTableColumn[]>(() => [
  { key: 'flow', label: t(`${area}.flow`), mobile: 'title' },
  { key: 'target', label: t(`${area}.target`), mobile: 'meta' },
  { key: 'status', label: t(`${area}.status`), mobile: 'field' },
  { key: 'trigger', label: t(`${area}.trigger`), mobile: 'field' },
  { key: 'queued', label: t(`${area}.queued`), mobile: 'hidden' },
  { key: 'took', label: t(`${area}.took`), mobile: 'hidden' },
  { key: 'details', label: t(`${area}.details`), mobile: 'hidden' },
])
const rows = computed(() =>
  props.runs.map((run) => ({
    id: run.id,
    run,
    flow: run.flow,
    target: runTargetOf(run, t).label,
    status: run.status,
    trigger: run.trigger,
    queued: dateTime(run.queuedAt),
    took: elapsed(run.startedAt, run.finishedAt),
    details: stepsDoneText(run, t),
  })),
)
</script>

<template>
  <DataTable
    :columns="columns"
    :rows="rows"
    row-key="id"
    :caption="t(`${area}.caption`)"
    :actions-label="t(`${area}.actions`)"
    actions-class="w-28"
    min-width="min-w-[64rem]"
    dense
  >
    <template #cell-flow="{ row }">
      <RouterLink
        :to="runLink(row.id)"
        class="font-mono font-semibold underline"
      >
        {{ row.run.flow }}
      </RouterLink>
      <span class="text-caption text-ink-muted block">
        {{ t(`${area}.revision`, { revision: row.run.revision }) }}
      </span>
    </template>
    <template #cell-target="{ row }">
      <RouterLink
        v-if="runTargetOf(row.run, t).to"
        :to="runTargetOf(row.run, t).to"
        class="text-caption break-all font-mono underline"
      >
        {{ runTargetOf(row.run, t).label }}
      </RouterLink>
      <span v-else>{{ runTargetOf(row.run, t).label }}</span>
    </template>
    <template #cell-status="{ row }">
      <span class="flex flex-wrap items-center gap-1">
        <RunStatus :status="row.run.status" />
        <Tag v-if="row.run.dismissed" tone="muted">
          {{ t('backoffice.pipelines.runs.tags.dismissed') }}
        </Tag>
        <Tag v-if="row.run.mode === 'dry-run'" tone="outline">
          {{ t('backoffice.pipelines.runs.tags.dryRun') }}
        </Tag>
      </span>
    </template>
    <template #cell-trigger="{ row }">
      {{ t(triggerKeys[row.run.trigger]) }}
      <span
        v-if="row.run.requestedBy"
        class="text-caption text-ink-muted block"
      >
        {{ t(`${area}.by`, { user: row.run.requestedBy }) }}
      </span>
      <RouterLink
        v-if="row.run.reuseFrom"
        :to="runLink(row.run.reuseFrom)"
        class="text-caption block underline"
      >
        {{ t(`${area}.reuses`, { id: shortId(row.run.reuseFrom) }) }}
      </RouterLink>
    </template>
    <template #cell-took="{ row }">
      <span class="whitespace-nowrap">{{ row.took }}</span>
    </template>
    <template #cell-details="{ row }">
      <span class="text-caption text-ink-muted block">{{ row.details }}</span>
      <span v-if="row.run.failedStep" class="block break-words">
        {{ t(`${area}.failedAt`, { step: row.run.failedStep }) }}
      </span>
      <span v-if="row.run.error" class="text-danger block break-words">
        {{ row.run.error.message }}
      </span>
    </template>
    <template v-if="dismissable" #actions="{ row }">
      <Button
        v-if="runActions(row.run, can).dismiss"
        size="xs"
        :aria-label="
          t('backoffice.pipelines.runs.dismiss.aria', {
            flow: row.run.flow,
            target: runTargetOf(row.run, t).label,
          })
        "
        @click="$emit('dismiss', row.run)"
      >
        {{ t('backoffice.pipelines.runs.dismiss.action') }}
      </Button>
    </template>
  </DataTable>
</template>
