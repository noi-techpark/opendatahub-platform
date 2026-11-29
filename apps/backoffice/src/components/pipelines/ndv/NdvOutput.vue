<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { MessageKey } from '@opendatahub/i18n'
import type {
  FlowRun,
  LogEntry,
  StepProgress,
  StepRun,
  StepStatus,
} from '../../../composables/engine-types.ts'
import type { StreamState } from '../../../composables/use-run-stream.ts'
import { useStepIO } from '../../../composables/use-engine.ts'
import PaneTabs from '../flowedit/PaneTabs.vue'
import ErrorDetails from '../ErrorDetails.vue'
import StepItems from '../StepItems.vue'
import StepLogs from '../StepLogs.vue'
import StepValueView from '../StepValueView.vue'
import {
  defaultItem,
  itemRows,
  runLink,
  shortId,
  stepRunOf,
} from '../engine.ts'
import type { CanvasNode } from '../canvas/types.ts'
import DataCard from './DataCard.vue'
import SchemaList from './SchemaList.vue'
import StepStatusTag from './StepStatusTag.vue'
import ViewToggle from './ViewToggle.vue'
import type { SchemaRow, ViewMode } from './schema.ts'

const props = defineProps<{
  node?: CanvasNode
  stepId: string
  run?: FlowRun
  stepRuns: StepRun[]
  entries: LogEntry[]
  state: StreamState
  error: string
  dropped: number
  progress?: Record<string, StepProgress>
  canDownload: boolean
  // Offered when the step can be tested; absent in a read-only view.
  canTest: boolean
  testing: boolean
  now?: number
}>()
const emit = defineEmits<{ test: [] }>()

const { t } = useMessages()
const tab = ref('output')
const mode = ref<ViewMode>('table')
const tabs = computed(() => [
  { id: 'output', label: t('backoffice.pipelines.ndv.output.tabOutput') },
  { id: 'logs', label: t('backoffice.pipelines.ndv.output.tabLogs') },
  { id: 'files', label: t('backoffice.pipelines.ndv.output.tabFiles') },
])

const summary = computed(() =>
  props.run?.steps.find((step) => step.stepId === props.stepId),
)
const items = computed(() => itemRows(props.stepRuns, props.stepId))
const chosen = ref<number>()
const item = computed(() =>
  items.value.length ? (chosen.value ?? defaultItem(items.value)) : undefined,
)
const latest = computed(() =>
  stepRunOf(props.stepRuns, props.stepId, item.value),
)
const status = computed(() => summary.value?.status ?? latest.value?.status)
const ran = computed(
  () =>
    props.run !== undefined &&
    status.value !== undefined &&
    !['pending', 'queued', 'skipped'].includes(status.value),
)

const io = useStepIO(
  () => props.run?.id ?? '',
  () => props.stepId,
  () => ran.value,
  () => item.value,
)
const outputs = computed(() => io.data.value?.outputs ?? {})
const inputs = computed(() => io.data.value?.inputs ?? {})
const fileOutputs = computed(() =>
  Object.entries(outputs.value).filter(([, value]) => value.file),
)
const fileInputs = computed(() =>
  Object.entries(inputs.value).filter(([, value]) => value.file),
)

const declared = computed<SchemaRow[]>(() =>
  (props.node?.outputs ?? []).map((port) => ({
    path: `steps.${props.stepId}.outputs.${port.name}`,
    name: port.name,
    type: port.type ?? '',
    depth: 0,
    ...(port.description ? { description: port.description } : {}),
  })),
)

const statusKeys = {
  pending: 'backoffice.pipelines.status.step.pending',
  queued: 'backoffice.pipelines.status.step.queued',
  running: 'backoffice.pipelines.status.step.running',
  waiting: 'backoffice.pipelines.status.step.waiting',
  succeeded: 'backoffice.pipelines.status.step.succeeded',
  failed: 'backoffice.pipelines.status.step.failed',
  skipped: 'backoffice.pipelines.status.step.skipped',
  cancelled: 'backoffice.pipelines.status.step.cancelled',
} as const satisfies Record<StepStatus, MessageKey>

function statusKey(value: StepStatus): MessageKey {
  return statusKeys[value]
}

watch(
  () => props.stepId,
  () => {
    chosen.value = undefined
    tab.value = 'output'
  },
)
</script>

<template>
  <section
    class="flex h-full min-h-0 flex-col"
    aria-labelledby="ndv-output-title"
    data-testid="ndv-output"
  >
    <div
      class="border-line flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
    >
      <h3
        id="ndv-output-title"
        class="text-body-sm flex items-center gap-2 font-bold uppercase tracking-wide"
      >
        {{ t('backoffice.pipelines.ndv.output.title') }}
        <StepStatusTag v-if="ran && status" :status="status" />
      </h3>
      <ViewToggle
        v-if="tab === 'output'"
        v-model="mode"
        :label="t('backoffice.pipelines.ndv.output.view')"
      />
    </div>
    <PaneTabs
      v-model="tab"
      :label="t('backoffice.pipelines.ndv.output.tabs')"
      id-base="ndv-out"
      :tabs="tabs"
    />
    <div
      :id="`ndv-out-panel-${tab}`"
      role="tabpanel"
      :aria-labelledby="`ndv-out-tab-${tab}`"
      class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
    >
      <template v-if="tab === 'output'">
        <StepItems
          v-if="items.length"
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
          :title="
            t('backoffice.pipelines.ndv.output.attempt', {
              number: latest.attempt,
            })
          "
        />
        <p
          v-if="latest?.reusedFrom"
          class="bg-success-soft text-success rounded-control text-caption px-3 py-2"
          data-testid="reused-notice"
        >
          {{ t('backoffice.pipelines.ndv.output.reused') }}
          <RouterLink :to="runLink(latest.reusedFrom.runId)">
            {{ shortId(latest.reusedFrom.runId) }}</RouterLink>.
        </p>
        <template v-if="run && ran">
          <p
            v-if="io.isPending.value"
            class="text-ink-muted text-body-sm"
            role="status"
          >
            {{ t('backoffice.pipelines.ndv.loadingOutputs') }}
          </p>
          <p
            v-else-if="io.error.value"
            class="text-danger text-body-sm"
            role="alert"
          >
            {{ io.error.value.message }}
          </p>
          <p
            v-else-if="!Object.keys(outputs).length"
            class="text-ink-muted text-body-sm"
          >
            {{ t('backoffice.pipelines.ndv.output.noOutputs') }}
          </p>
          <DataCard
            v-for="(value, name) in outputs"
            :key="name"
            :name="String(name)"
            :value="value"
            :mode="mode"
            :run-id="run.id"
            :step-id="stepId"
            side="output"
            :item="item"
            :can-download="canDownload"
            path=""
            :targets="[]"
          />
        </template>
        <template v-else>
          <p class="text-ink-muted text-body-sm" data-testid="ndv-output-empty">
            <template v-if="run">
              {{
                status
                  ? t('backoffice.pipelines.ndv.output.noDataInStatus', {
                      id: shortId(run.id),
                      status: t(statusKey(status)),
                    })
                  : t('backoffice.pipelines.ndv.output.noDataIn', {
                      id: shortId(run.id),
                    })
              }}
            </template>
            <template v-else>{{
              t('backoffice.pipelines.ndv.output.noRunData')
            }}</template>
            <template v-if="canTest">
              {{ t('backoffice.pipelines.ndv.output.testToSee') }}</template
            >
          </p>
          <SchemaList
            v-if="declared.length"
            :rows="declared"
            :mappable="false"
            :targets="[]"
            :label="t('backoffice.pipelines.ndv.output.declared')"
          />
        </template>
        <div v-if="canTest">
          <Button size="sm" :disabled="testing" @click="emit('test')">
            {{
              testing
                ? t('backoffice.pipelines.ndv.header.starting')
                : t('backoffice.pipelines.ndv.header.test')
            }}
          </Button>
        </div>
      </template>
      <StepLogs
        v-else-if="tab === 'logs'"
        :entries="entries"
        :state="state"
        :error="error"
        :dropped="dropped"
        :step-id="stepId"
        :item="item"
      />
      <template v-else>
        <p v-if="!run" class="text-ink-muted text-body-sm">
          {{ t('backoffice.pipelines.ndv.output.filesAfterRun') }}
        </p>
        <p
          v-else-if="!fileInputs.length && !fileOutputs.length"
          class="text-ink-muted text-body-sm"
        >
          {{ t('backoffice.pipelines.ndv.output.noFiles') }}
        </p>
        <section v-if="fileInputs.length" class="flex flex-col gap-2">
          <h4
            class="text-ink-muted text-caption font-bold uppercase tracking-wide"
          >
            {{ t('backoffice.pipelines.ndv.output.inputFiles') }}
          </h4>
          <div
            v-for="[name, value] in fileInputs"
            :key="name"
            class="border-line rounded-control border p-2"
          >
            <p class="text-body-sm font-mono font-semibold">{{ name }}</p>
            <StepValueView
              v-if="run"
              :name="name"
              :value="value"
              :run-id="run.id"
              :step-id="stepId"
              side="input"
              :item="item"
              :can-download="canDownload"
            />
          </div>
        </section>
        <section v-if="fileOutputs.length" class="flex flex-col gap-2">
          <h4
            class="text-ink-muted text-caption font-bold uppercase tracking-wide"
          >
            {{ t('backoffice.pipelines.ndv.output.outputFiles') }}
          </h4>
          <div
            v-for="[name, value] in fileOutputs"
            :key="name"
            class="border-line rounded-control border p-2"
          >
            <p class="text-body-sm font-mono font-semibold">{{ name }}</p>
            <StepValueView
              v-if="run"
              :name="name"
              :value="value"
              :run-id="run.id"
              :step-id="stepId"
              side="output"
              :item="item"
              :can-download="canDownload"
            />
          </div>
        </section>
      </template>
    </div>
  </section>
</template>
