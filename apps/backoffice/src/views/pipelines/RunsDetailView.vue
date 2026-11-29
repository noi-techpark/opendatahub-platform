<script setup lang="ts">
import {
  Alert,
  Breadcrumb,
  Button,
  PageHeader,
  SegmentedControl,
} from 'opendatahub-vue-design'
import { toQueryRecord } from 'opendatahub-vue-design/url-state'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import {
  useCancelRun,
  useDismissRun,
  useFlowRun,
  useCreateFlowRun,
  useCreateTestRun,
  useLiveRun,
  useRetriedAs,
  useRetryRun,
} from '../../composables/use-engine.ts'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import ReasonDialog from '../../components/pipelines/ReasonDialog.vue'
import RunSummary from '../../components/pipelines/RunSummary.vue'
import StepOutline from '../../components/pipelines/StepOutline.vue'
import StepPanel from '../../components/pipelines/StepPanel.vue'
import RunGraph from '../../components/pipelines/canvas/RunGraph.vue'
import {
  defaultStep,
  heldByText,
  runActions,
  runLink,
  runProblemMessage,
  runStatusKeys,
  runTargetOf,
  canRetryStep,
} from '../../components/pipelines/engine.ts'
import QueryState from '../../components/QueryState.vue'
import { errorText } from '../../api/error-text.ts'
import { runDetailUrl } from './runs-detail.url.ts'
import { isNotFound, isPaused } from '../../api/result.ts'

const { t } = useMessages()
const { can } = useRoles()
const area = 'backoffice.pipelines.runs.detail'

const route = useRoute()
const router = useRouter()
const runId = computed(() => String(route.params.runId))
const detail = useFlowRun(runId)
const stream = useLiveRun(runId)
const retry = useRetryRun()
const cancel = useCancelRun()
const dismiss = useDismissRun()
const rerun = useCreateFlowRun()
const testRun = useCreateTestRun()

const run = computed(() => detail.data.value?.run)
const retriedAs = useRetriedAs(run)
const finallySteps = computed(
  () =>
    new Set(
      (detail.data.value?.stepRuns ?? [])
        .filter((row) => row.finally)
        .map((row) => row.stepId),
    ),
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  {
    label: t('backoffice.pipelines.titles.runs'),
    href: '/catalog/pipelines/runs',
  },
  { label: run.value ? run.value.flow : t(`${area}.title`) },
])
const heldByLine = computed(() => {
  const pauses = heldBy.value.map((key) => heldByText(key, t)).join(', ')
  return t(
    heldBy.value.length === 1 ? `${area}.heldByOne` : `${area}.heldByMany`,
    { pauses },
  )
})
const actions = computed(() =>
  run.value ? runActions(run.value, can) : undefined,
)
// The engine says a pause holds a retry or a new run back with a conflict of type paused; the next
// retry or new run then carries force. Any other conflict, an active run for instance, is only shown.
const needsForce = ref(false)
const heldBy = ref<string[]>([])
const url = useUrlState(runDetailUrl, { router })
const view = url.model('view')
const panel = url.model('panel')
const item = url.model('item')
const firstStep = ref('')
const selected = computed(() => {
  const chosen = url.state.value.sel
  const known = run.value?.steps.some((step) => step.stepId === chosen?.id)
  return chosen?.layer === 'step' && known ? chosen.id : firstStep.value
})
const viewOptions = computed(() => [
  { value: 'graph', label: t(`${area}.graph`) },
  { value: 'list', label: t(`${area}.list`) },
])

function showAs(value: string | undefined) {
  if (value === 'graph' || value === 'list') view.value = value
}

function selectStep(stepId: string) {
  url.set({ sel: { layer: 'step', id: stepId }, item: undefined })
}

const now = ref(Date.now())
const message = ref('')
const failure = ref('')
const cancelDialog = ref<InstanceType<typeof ReasonDialog>>()
const dismissDialog = ref<InstanceType<typeof ReasonDialog>>()

const selectedSummary = computed(() =>
  run.value?.steps.find((step) => step.stepId === selected.value),
)
const canTestSelected = computed(
  () =>
    Boolean(actions.value?.testRun) &&
    selectedSummary.value !== undefined &&
    !finallySteps.value.has(selected.value) &&
    !['pending', 'queued', 'running', 'waiting'].includes(
      selectedSummary.value.status,
    ),
)
const canRetrySelected = computed(
  () =>
    Boolean(actions.value?.retry) &&
    canRetryStep(selectedSummary.value, finallySteps.value.has(selected.value)),
)

const timer = setInterval(() => (now.value = Date.now()), 1000)
onScopeDispose(() => clearInterval(timer))

// The first selection sticks, so a run that finishes does not move the panel to another step.
watch(
  run,
  (value) => {
    if (value && !firstStep.value) firstStep.value = defaultStep(value)
  },
  { immediate: true },
)

watch(runId, () => {
  firstStep.value = ''
  message.value = ''
  failure.value = ''
  needsForce.value = false
  heldBy.value = []
})

async function attempt(work: () => Promise<string>, overridable = false) {
  message.value = ''
  failure.value = ''
  try {
    message.value = await work()
    needsForce.value = false
    heldBy.value = []
  } catch (error) {
    needsForce.value = overridable && isPaused(error)
    heldBy.value = needsForce.value
      ? (error as { pauses: string[] }).pauses
      : []
    failure.value = needsForce.value ? '' : runProblemMessage(error, t)
  }
}

// The run that follows is shown the way this one is, graph or list.
function openRun(id: string) {
  return router.push({
    path: runLink(id),
    query: toQueryRecord(runDetailUrl.write({ view: view.value })),
  })
}

function pickStep(stepId: string) {
  if (stepId) selectStep(stepId)
}

function openCancel() {
  cancel.reset()
  cancelDialog.value?.open()
}

function openDismiss() {
  dismiss.reset()
  dismissDialog.value?.open()
}

// A retry is a new run that reuses what did not change; the retried run stays as it was.
function retryFrom(stepId?: string) {
  return attempt(async () => {
    const queued = await retry.mutateAsync({
      runId: runId.value,
      ...(stepId ? { fromStep: stepId } : {}),
      force: needsForce.value,
    })
    await openRun(queued.id)
    return ''
  }, true)
}

async function confirmCancel(reason: string) {
  try {
    await cancel.mutateAsync({ runId: runId.value, reason })
  } catch {
    return
  }
  cancelDialog.value?.close()
  message.value = t(`${area}.cancelling`)
}

async function confirmDismiss(reason: string) {
  try {
    await dismiss.mutateAsync({ runId: runId.value, reason })
  } catch {
    return
  }
  dismissDialog.value?.close()
  message.value = t(`${area}.dismissed`)
}

function runAgain() {
  return attempt(async () => {
    const queued = await rerun.mutateAsync({
      run: run.value!,
      force: needsForce.value,
    })
    return t(`${area}.queuedNew`, { id: queued.id })
  }, true)
}

// A test run takes this run's outputs where nothing changed. For one step it reruns only that
// step, on the recorded inputs; the full options are in the flow editor's test run panel.
function testFrom(stepId?: string) {
  return attempt(async () => {
    const source = run.value!
    const queued = await testRun.mutateAsync({
      flow: source.flow,
      revision: source.revision,
      ...(source.distributionId
        ? { distributionId: source.distributionId }
        : {}),
      ...(source.datasetId ? { datasetId: source.datasetId } : {}),
      params: source.params,
      reuseFrom: source.id,
      ...(stepId ? { untilStep: stepId, rerunSteps: [stepId] } : {}),
      dryRun: true,
    })
    await openRun(queued.id)
    return ''
  })
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      :title="
        run ? `${run.flow}: ${runTargetOf(run, t).label}` : t(`${area}.title`)
      "
      :description="
        run ? t(`${area}.subtitle`, { id: run.id }) : t(`${area}.loading`)
      "
    >
      <template #breadcrumb>
        <Breadcrumb
          :items="trail"
          size="sm"
          :label="t('backoffice.editor.breadcrumb')"
        />
      </template>
      <template #actions>
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="actions?.retry"
            variant="primary"
            :disabled="retry.isPending.value"
            @click="retryFrom()"
          >
            {{ needsForce ? t(`${area}.retryAnyway`) : t(`${area}.retry`) }}
          </Button>
          <Button v-if="actions?.cancel" variant="danger" @click="openCancel">
            {{ t(`${area}.cancel`) }}
          </Button>
          <Button v-if="actions?.dismiss" @click="openDismiss">
            {{ t(`${area}.dismiss`) }}
          </Button>
          <Button
            v-if="actions?.rerun"
            :disabled="rerun.isPending.value"
            @click="runAgain()"
          >
            {{ needsForce ? t(`${area}.runAnyway`) : t(`${area}.rerun`) }}
          </Button>
          <Button
            v-if="actions?.testRun"
            :disabled="testRun.isPending.value"
            @click="testFrom()"
          >
            {{ t(`${area}.dryAgain`) }}
          </Button>
        </div>
      </template>
    </PageHeader>
    <RouterLink
      to="/catalog/pipelines/runs"
      class="text-body-sm w-fit underline"
    >
      {{ t(`${area}.allRuns`) }}
    </RouterLink>
    <PauseBanner />
    <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
    <Alert v-else-if="message" tone="success">{{ message }}</Alert>
    <Alert v-if="needsForce" tone="warning" data-testid="held-by-pause">
      {{ heldByLine }}
    </Alert>
    <p v-if="actions?.retryExpired" class="text-ink-muted text-body-sm">
      {{ t(`${area}.retryExpired`) }}
    </p>
    <Alert
      v-if="detail.error.value && isNotFound(detail.error.value)"
      tone="danger"
      :title="t(`${area}.notFoundTitle`)"
    >
      {{ t(`${area}.notFound`) }}
    </Alert>
    <QueryState
      v-else
      :loading="detail.isPending.value"
      :error="detail.error.value"
      @retry="detail.refetch()"
    >
      <template v-if="detail.data.value && run">
        <p class="sr-only" aria-live="polite">
          {{
            t(`${area}.statusLive`, { status: t(runStatusKeys[run.status]) })
          }}
        </p>
        <RunSummary
          :run="run"
          :retried-as="retriedAs.data.value"
          :finally-steps="finallySteps"
        />
        <div class="flex flex-wrap items-center gap-3">
          <h2 v-if="view === 'graph'" id="graph-heading" class="text-title-sm">
            {{ t(`${area}.stepsHeading`) }}
          </h2>
          <div class="ml-auto">
            <SegmentedControl
              :model-value="view"
              :options="viewOptions"
              :aria-label="t(`${area}.showAs`)"
              size="sm"
              @update:model-value="showAs"
            />
          </div>
        </div>
        <section
          v-if="view === 'graph'"
          aria-labelledby="graph-heading"
          class="flex flex-col gap-3"
        >
          <RunGraph :run="run" :selected="selected" @select="pickStep" />
          <p
            v-if="canRetrySelected || canTestSelected"
            class="text-body-sm flex flex-wrap items-center gap-3"
          >
            <span>{{ t(`${area}.step`, { id: selected }) }}</span>
            <Button
              v-if="canRetrySelected"
              size="xs"
              :aria-label="t(`${area}.retryFromAria`, { id: selected })"
              @click="retryFrom(selected)"
            >
              {{ t(`${area}.retryFrom`) }}
            </Button>
            <Button
              v-if="canTestSelected"
              size="xs"
              :aria-label="t(`${area}.rerunDryAria`, { id: selected })"
              @click="testFrom(selected)"
            >
              {{ t(`${area}.rerunDry`) }}
            </Button>
          </p>
        </section>
        <StepOutline
          v-else
          :run="run"
          :step-runs="detail.data.value.stepRuns"
          :graph="detail.data.value.graph"
          :progress="stream.progress.value"
          :selected="selected"
          :can-retry="Boolean(actions?.retry)"
          :can-test="Boolean(actions?.testRun)"
          :finally-steps="finallySteps"
          :now="now"
          @select="selectStep"
          @retry="retryFrom"
          @test="testFrom"
        />
        <StepPanel
          v-if="selected"
          :key="selected"
          v-model:panel="panel"
          v-model:item="item"
          :run="run"
          :step-id="selected"
          :step-runs="detail.data.value.stepRuns"
          :entries="stream.entries.value"
          :state="stream.state.value"
          :error="stream.error.value"
          :dropped="stream.dropped.value"
          :can-download="can('pipeline-operator')"
          :finally-step="finallySteps.has(selected)"
          :progress="stream.progress.value"
          :now="now"
        />
      </template>
    </QueryState>
    <ReasonDialog
      v-if="can('pipeline-operator')"
      ref="cancelDialog"
      :title="t(`${area}.cancelDialog.title`)"
      :description="t(`${area}.cancelDialog.description`)"
      :confirm-label="t(`${area}.cancelDialog.confirm`)"
      variant="danger"
      :pending="cancel.isPending.value"
      :error="cancel.error.value ? errorText(cancel.error.value, t) : undefined"
      @confirm="confirmCancel"
    />
    <ReasonDialog
      v-if="can('pipeline-operator')"
      ref="dismissDialog"
      :title="t('backoffice.pipelines.runs.dismiss.title')"
      :description="t('backoffice.pipelines.runs.dismiss.descriptionDetail')"
      :confirm-label="t('backoffice.pipelines.runs.dismiss.confirm')"
      :pending="dismiss.isPending.value"
      :error="
        dismiss.error.value ? errorText(dismiss.error.value, t) : undefined
      "
      @confirm="confirmDismiss"
    />
  </div>
</template>
