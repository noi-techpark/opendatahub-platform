<script setup lang="ts">
import { sayError } from '../../../flowdoc/message.ts'
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  FlowEditError,
  IDENT_PATTERN,
  setInput,
  updateStep,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import type {
  FlowRun,
  FlowTarget,
  LogEntry,
  StepProgress,
  StepRun,
  StepType,
} from '../../../composables/engine-types.ts'
import type { StreamState } from '../../../composables/use-run-stream.ts'
import { buildCanvasModel } from '../canvas/model.ts'
import type { MappedProblem } from '../forms/index.ts'
import { inputRows } from '../forms/inputs.ts'
import { stepRecord } from '../forms/references.ts'
import SearchSelect from '../../form/SearchSelect.vue'
import { targetOptions } from '../testrun/use-test-targets.ts'
import ColumnResizer from './ColumnResizer.vue'
import NdvHeader from './NdvHeader.vue'
import NdvInput from './NdvInput.vue'
import NdvOutput from './NdvOutput.vue'
import NdvParams from './NdvParams.vue'
import type { MapTarget } from './MapButton.vue'
import { useStepTest } from './use-step-test.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    stepTypes: StepType[]
    scripts: string[]
    problems?: MappedProblem[]
    // No edits, no test: the details of a run that was.
    readonly?: boolean
    canAuthor?: boolean
    flowName: string
    target?: FlowTarget
    run?: FlowRun
    stepRuns?: StepRun[]
    entries?: LogEntry[]
    state?: StreamState
    error?: string
    dropped?: number
    progress?: Record<string, StepProgress>
    canDownload?: boolean
    now?: number
  }>(),
  {
    problems: () => [],
    readonly: false,
    canAuthor: true,
    target: 'distribution',
    run: undefined,
    stepRuns: () => [],
    entries: () => [],
    state: 'idle',
    error: '',
    dropped: 0,
    progress: undefined,
    canDownload: false,
    now: undefined,
  },
)
const emit = defineEmits<{
  'update:flow': [flow: FlowDoc]
  close: []
  select: [stepId: string]
  tested: [run: FlowRun]
}>()

const { t } = useMessages()
const dialog = ref<HTMLDialogElement>()
const body = ref<HTMLElement>()
const message = ref('')
let opener: HTMLElement | null = null
let pressedOnBackdrop = false

const model = computed(() =>
  buildCanvasModel(props.flow, props.stepTypes, props.run?.steps ?? []),
)
const node = computed(() =>
  model.value.nodes.find((candidate) => candidate.id === props.stepId),
)
const status = computed(
  () => props.run?.steps.find((step) => step.stepId === props.stepId)?.status,
)
const locked = computed(
  () =>
    props.readonly || !props.canAuthor || props.flow.syntaxProblems.length > 0,
)

const order = computed(() => props.flow.graph.order ?? props.flow.graph.steps)
const at = computed(() => order.value.indexOf(props.stepId))

const stepTest = useStepTest({
  flow: () => props.flowName,
  target: () => props.target,
  doc: () => props.flow,
  run: () => props.run,
})
const testBlocked = computed(() => {
  if (props.flow.syntaxProblems.length > 0)
    return t('backoffice.pipelines.ndv.blocked.syntax')
  if (!stepTest.ready.value)
    return props.target === 'dataset'
      ? t('backoffice.pipelines.ndv.blocked.dataset')
      : t('backoffice.pipelines.ndv.blocked.distribution')
  return ''
})

async function testStep() {
  const started = await stepTest.test(props.stepId)
  if (started) emit('tested', started)
}

const targets = computed<MapTarget[]>(() => {
  const rows = inputRows(
    props.flow,
    props.stepId,
    props.stepTypes,
  ).map<MapTarget>((row) => ({
    name: row.name,
    ...(row.type !== 'any' ? { type: row.type } : {}),
  }))
  const step = stepRecord(props.flow, props.stepId)
  const free =
    step?.kind === 'script' ||
    !props.stepTypes.some((type) => type.uses === step?.uses)
  return free
    ? [...rows, { name: '', label: t('backoffice.pipelines.ndv.map.newInput') }]
    : rows
})

function map(path: string, input: string) {
  const last = path.split('.').pop() ?? 'value'
  const name =
    input || last.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z]/, 'v')
  if (!IDENT_PATTERN.test(name)) {
    message.value = t('backoffice.pipelines.ndv.map.badName', { name: last })
    return
  }
  try {
    emit('update:flow', setInput(props.flow, props.stepId, name, { ref: path }))
    message.value = t('backoffice.pipelines.ndv.map.mapped', { path, name })
  } catch (error) {
    if (error instanceof FlowEditError) {
      message.value = sayError(error, t)
      return
    }
    throw error
  }
}

// The step now runs the copy of a shared script made for this flow.
function rewire(script: string) {
  try {
    emit('update:flow', updateStep(props.flow, props.stepId, { uses: script }))
    message.value = t('backoffice.pipelines.ndv.rewired', {
      step: props.stepId,
      script,
    })
  } catch (error) {
    if (error instanceof FlowEditError) {
      message.value = sayError(error, t)
      return
    }
    throw error
  }
}

const mappable = computed(() => !locked.value)

const MIN = 220
const GAP = 12
const MIDDLE = 360
const wide = ref(true)
const width = ref(1200)
const left = ref(0)
const right = ref(0)

function measure() {
  const size = body.value?.clientWidth || 1200
  width.value = size
  wide.value = size >= 900
  if (left.value === 0) left.value = Math.round(size * 0.26)
  if (right.value === 0) right.value = Math.round(size * 0.28)
}

const leftMax = computed(() => width.value - right.value - MIDDLE - GAP)
const rightMax = computed(() => width.value - left.value - MIDDLE - GAP)
const columns = computed(() =>
  wide.value
    ? {
        gridTemplateColumns: `${left.value}px 6px minmax(0, 1fr) 6px ${right.value}px`,
      }
    : {},
)

let watcher: ResizeObserver | undefined

onMounted(() => {
  opener = document.activeElement as HTMLElement | null
  if (dialog.value?.showModal) dialog.value.showModal()
  else dialog.value?.setAttribute('open', '')
  measure()
  if (typeof ResizeObserver !== 'undefined' && body.value) {
    watcher = new ResizeObserver(measure)
    watcher.observe(body.value)
  }
  void nextTick(() =>
    dialog.value
      ?.querySelector<HTMLElement>('[data-testid="ndv-close"]')
      ?.focus(),
  )
})

onBeforeUnmount(() => {
  watcher?.disconnect()
  if (dialog.value?.open) dialog.value.close?.()
  if (opener?.isConnected) opener.focus()
})

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  const target = event.target as HTMLElement | null
  // Escape leaves the code editor first (Escape, then Tab), and closes a menu before the view.
  if (target?.closest('.cm-editor')) event.preventDefault()
}

function onCancel(event: Event) {
  event.preventDefault()
  const active = document.activeElement as HTMLElement | null
  if (active?.closest('.cm-editor')) return
  emit('close')
}

function onBackdropDown(event: MouseEvent) {
  pressedOnBackdrop = event.target === dialog.value
}

function onBackdropClick(event: MouseEvent) {
  if (pressedOnBackdrop && event.target === dialog.value) emit('close')
  pressedOnBackdrop = false
}

function go(offset: number) {
  const next = order.value[at.value + offset]
  if (next) emit('select', next)
}
</script>

<template>
  <dialog
    ref="dialog"
    class="ndv border-line bg-surface text-ink rounded-control backdrop:bg-ink/55 fixed inset-6 m-0 h-[calc(100vh-48px)] max-h-none w-[calc(100vw-48px)] max-w-none overflow-hidden border p-0 shadow-lg"
    aria-labelledby="ndv-name"
    data-testid="node-details"
    @cancel="onCancel"
    @keydown="onKeydown"
    @mousedown="onBackdropDown"
    @click="onBackdropClick"
  >
    <div class="bg-surface text-ink flex h-full min-h-0 flex-col">
      <NdvHeader
        v-if="node"
        :flow="flow"
        :node="node"
        :status="status"
        :readonly="locked"
        :can-test="!readonly && canAuthor"
        :testing="stepTest.pending.value"
        :test-blocked="testBlocked"
        :has-previous="at > 0"
        :has-next="at >= 0 && at < order.length - 1"
        @update:flow="emit('update:flow', $event)"
        @test="testStep"
        @previous="go(-1)"
        @next="go(1)"
        @close="emit('close')"
      />
      <header v-else class="flex items-center justify-between p-4">
        <h2 id="ndv-name" class="text-title-sm font-bold">
          {{ t('backoffice.pipelines.ndv.fallbackTitle', { id: stepId }) }}
        </h2>
        <Button data-testid="ndv-close" @click="emit('close')">
          {{ t('backoffice.pipelines.ndv.header.close') }}
        </Button>
      </header>
      <p
        v-if="stepTest.failure.value"
        class="border-line bg-danger-soft text-danger text-body-sm border-b px-4 py-2 font-semibold"
        role="alert"
        data-testid="ndv-test-failure"
      >
        {{ stepTest.failure.value }}
      </p>
      <div
        v-if="
          stepTest.needsDistribution.value && !run?.distributionId && !readonly
        "
        class="border-line bg-surface-muted text-body-sm flex flex-wrap items-center gap-2 border-b px-4 py-1.5"
        data-testid="ndv-test-target"
      >
        <label
          id="ndv-distribution-label"
          for="ndv-distribution"
          class="font-semibold"
          >{{ t('backoffice.pipelines.ndv.target.label') }}</label
        >
        <div class="w-72 max-w-full">
          <SearchSelect
            id="ndv-distribution"
            aria-labelledby="ndv-distribution-label"
            :model-value="stepTest.typed.value || undefined"
            :label="t('backoffice.pipelines.ndv.target.label')"
            :options="targetOptions(stepTest.suggestions.value)"
            allow-custom
            :placeholder="
              stepTest.distributionId.value ||
              t('backoffice.pipelines.ndv.target.placeholder')
            "
            block
            class="font-mono"
            @update:model-value="stepTest.typed.value = $event ?? ''"
          />
        </div>
        <span class="text-ink-muted text-caption">{{
          t('backoffice.pipelines.ndv.target.hint')
        }}</span>
      </div>
      <p class="sr-only" role="status" data-testid="ndv-message">
        {{ message }}
      </p>
      <div
        ref="body"
        class="min-h-0 flex-1"
        :class="wide ? 'grid' : 'flex flex-col gap-2 overflow-y-auto'"
        :style="columns"
      >
        <div class="min-h-0 min-w-0" :class="wide ? '' : 'min-h-[18rem]'">
          <NdvInput
            :flow="flow"
            :step-id="stepId"
            :step-types="stepTypes"
            :model="model"
            :run="run"
            :can-download="canDownload"
            :mappable="mappable"
            :targets="targets"
            @map="map"
          />
        </div>
        <ColumnResizer
          v-if="wide"
          :label="t('backoffice.pipelines.ndv.resize.input')"
          :value="left"
          :min="MIN"
          :max="leftMax"
          @resize="left = $event"
        />
        <div class="min-h-0 min-w-0" :class="wide ? '' : 'min-h-[24rem]'">
          <NdvParams
            :flow="flow"
            :step-id="stepId"
            :step-types="stepTypes"
            :scripts="scripts"
            :problems="problems"
            :locked="locked"
            :can-author="canAuthor && !readonly"
            :flow-name="flowName"
            @update:flow="emit('update:flow', $event)"
            @rewire="rewire"
          />
        </div>
        <ColumnResizer
          v-if="wide"
          :label="t('backoffice.pipelines.ndv.resize.output')"
          inverse
          :value="right"
          :min="MIN"
          :max="rightMax"
          @resize="right = $event"
        />
        <div class="min-h-0 min-w-0" :class="wide ? '' : 'min-h-[18rem]'">
          <NdvOutput
            :node="node"
            :step-id="stepId"
            :run="run"
            :step-runs="stepRuns"
            :entries="entries"
            :state="state"
            :error="error"
            :dropped="dropped"
            :progress="progress"
            :can-download="canDownload"
            :can-test="!readonly && canAuthor"
            :testing="stepTest.pending.value"
            :now="now"
            @test="testStep"
          />
        </div>
      </div>
    </div>
  </dialog>
</template>
