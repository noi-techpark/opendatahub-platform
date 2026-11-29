<script setup lang="ts">
import { Panel, Tabs, Tag } from 'opendatahub-vue-design'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type {
  FlowRun,
  LogEntry,
  StepProgress,
  StepRun,
} from '../../composables/engine-types.ts'
import type { StreamState } from '../../composables/use-run-stream.ts'
import ErrorDetails from './ErrorDetails.vue'
import RunComparisonPanel from './RunComparisonPanel.vue'
import StepIOPanel from './StepIOPanel.vue'
import StepItems from './StepItems.vue'
import StepLogs from './StepLogs.vue'
import StepStatus from './StepStatus.vue'
import { defaultItem, itemRows, runLink, shortId, stepRunOf } from './engine.ts'
import { useRunFormat } from './use-run-format.ts'

const props = defineProps<{
  run: FlowRun
  stepId: string
  stepRuns: StepRun[]
  entries: LogEntry[]
  state: StreamState
  error: string
  dropped: number
  canDownload: boolean
  finallyStep?: boolean
  progress?: Record<string, StepProgress>
  now?: number
}>()

const { t } = useMessages()
const { number } = useRunFormat()
const area = 'backoffice.pipelines.steps.panel'

const tabs = computed(() => [
  { value: 'logs', label: t(`${area}.logs`) },
  { value: 'io', label: t(`${area}.io`) },
  { value: 'compare', label: t(`${area}.compare`) },
])
const active = defineModel<string>('panel', { default: 'logs' })
const items = computed(() => itemRows(props.stepRuns, props.stepId))
const chosen = defineModel<number | undefined>('item')
// A forEach step opens on the entry that needs a look: the first that failed.
const item = computed(() => {
  if (!items.value.length) return undefined
  const known = items.value.some((row) => row.item === chosen.value)
  return known ? chosen.value : defaultItem(items.value)
})
const latest = computed(() =>
  stepRunOf(props.stepRuns, props.stepId, item.value),
)
const status = computed(
  () =>
    props.run.steps.find((step) => step.stepId === props.stepId)?.status ??
    latest.value?.status,
)
</script>

<template>
  <Panel aria-labelledby="step-panel-heading" data-test="step-panel">
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center gap-3">
        <h2 id="step-panel-heading" class="text-title-sm">
          {{ t(`${area}.heading`, { id: stepId }) }}
        </h2>
        <StepStatus v-if="status" :status="status" />
        <Tag v-if="item !== undefined" tone="muted">
          {{ t('backoffice.pipelines.runs.tags.item', { item }) }}
        </Tag>
        <Tag v-if="finallyStep" tone="muted">
          {{ t('backoffice.pipelines.runs.tags.finally') }}
        </Tag>
        <Tag v-if="latest?.reusedFrom" tone="outline">
          {{ t('backoffice.pipelines.runs.tags.reused') }}
        </Tag>
      </div>
      <StepItems
        :step-id="stepId"
        :step-runs="stepRuns"
        :progress="progress"
        :selected="item"
        :now="now"
        @select="chosen = $event"
      />
      <ErrorDetails
        v-if="latest?.error"
        :error="latest.error"
        :title="t(`${area}.attempt`, { attempt: latest.attempt })"
      />
      <I18nT
        v-if="latest?.reusedFrom"
        :keypath="`${area}.reused`"
        tag="p"
        class="bg-success-soft text-success text-body-sm rounded-control px-3 py-2"
        data-testid="reused-notice"
      >
        <template #run>
          <RouterLink :to="runLink(latest.reusedFrom.runId)" class="underline">
            {{
              t('backoffice.pipelines.runs.summary.runRef', {
                id: shortId(latest.reusedFrom.runId),
              })
            }}
          </RouterLink>
        </template>
      </I18nT>
      <p
        v-if="finallyStep"
        class="text-ink-muted text-body-sm"
        data-testid="finally-notice"
      >
        {{ t(`${area}.finallyNotice`) }}
      </p>
      <dl
        v-if="latest?.metrics?.length"
        class="text-body-sm grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-3"
        :aria-label="t(`${area}.metrics`)"
      >
        <div
          v-for="metric in latest.metrics"
          :key="metric.name"
          class="flex gap-2"
        >
          <dt class="text-ink-muted font-mono">{{ metric.name }}</dt>
          <dd class="font-mono">
            {{ number(metric.value) }}
            <span v-if="metric.unit" class="text-ink-muted">{{
              metric.unit
            }}</span>
          </dd>
        </div>
      </dl>
      <Tabs v-model="active" :tabs="tabs" :label="t(`${area}.tabs`)">
        <template #logs>
          <StepLogs
            :entries="entries"
            :state="state"
            :error="error"
            :dropped="dropped"
            :step-id="stepId"
            :item="item"
          />
        </template>
        <template #io>
          <StepIOPanel
            :run-id="run.id"
            :step-id="stepId"
            :item="item"
            :can-download="canDownload"
          />
        </template>
        <template #compare>
          <RunComparisonPanel :run-id="run.id" :step-id="stepId" />
        </template>
      </Tabs>
    </div>
  </Panel>
</template>
