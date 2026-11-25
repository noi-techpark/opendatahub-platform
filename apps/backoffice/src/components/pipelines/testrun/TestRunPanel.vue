<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import {
  Alert,
  Button,
  ChoiceChipGroup,
  Checkbox,
  FormField,
  Select,
} from '@odh/design-system'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, reactive, ref, watch } from 'vue'
import { loadFlow, type FlowDoc } from '../../../flowdoc/index.ts'
import { problemsOf } from '../../../composables/engine-problems.ts'
import type {
  FlowRun,
  FlowTarget,
  ValidationProblem,
} from '../../../composables/engine-types.ts'
import {
  useCreateTestRun,
  useDistributionFlows,
  useFlowRevision,
  useRevisions,
} from '../../../composables/use-engine.ts'
import { useScriptDrafts } from '../../../composables/use-script-drafts.ts'
import CheckboxGroup from '../../form/CheckboxGroup.vue'
import SelectField from '../../form/SelectField.vue'
import TextField from '../../form/TextField.vue'
import { runTargetOf } from '../engine.ts'
import { issueText } from '../forms/messages.ts'
import { useFormat } from '../forms/use-format.ts'
import ScriptChoiceRow from './ScriptChoiceRow.vue'
import {
  mustBeDryRun,
  overrideOf,
  parseJsonObject,
  scriptsUsed,
  testRunRequest,
  type ScriptChoice,
} from './requests.ts'
import { useReuseRuns } from './use-reuse-runs.ts'
import { useTestTargets } from './use-test-targets.ts'

const props = defineProps<{
  flow: string
  target: FlowTarget
  // What the editor holds now; the draft source runs this text. Absent when a stored revision runs.
  doc?: FlowDoc
  syntaxError?: boolean
  // The test run just started, offered first as the run to reuse.
  last?: string
  // A dry run of one stored revision against one distribution, as the distribution lists start it:
  // nothing to edit, so the source, the edit loop and the script choices are left out.
  compact?: boolean
  distribution?: string
  revision?: number
}>()
const emit = defineEmits<{ started: [run: FlowRun] }>()

const { t } = useMessages()
const format = useFormat()
const drafts = useScriptDrafts()
const start = useCreateTestRun()

const settingsExample = '{"pageSize": 20}'

const triggerKeys = {
  schedule: 'backoffice.pipelines.trigger.schedule',
  'after-run': 'backoffice.pipelines.trigger.after-run',
  manual: 'backoffice.pipelines.trigger.manual',
  test: 'backoffice.pipelines.trigger.test',
  retry: 'backoffice.pipelines.trigger.retry',
} as const satisfies Record<FlowRun['trigger'], MessageKey>

const statusKeys = {
  queued: 'backoffice.pipelines.status.run.queued',
  running: 'backoffice.pipelines.status.run.running',
  succeeded: 'backoffice.pipelines.status.run.succeeded',
  failed: 'backoffice.pipelines.status.run.failed',
  cancelled: 'backoffice.pipelines.status.run.cancelled',
} as const satisfies Record<FlowRun['status'], MessageKey>

const source = ref<'draft' | 'stored'>(props.compact ? 'stored' : 'draft')
const revision = ref(props.revision ? String(props.revision) : '')
const distributionId = ref(props.distribution ?? '')
const datasetId = ref('')
const untilStep = ref('')
const reuseFrom = ref('')
const rerun = ref<string[]>([])
const wet = ref(false)
const paramsText = ref('')
const choices = reactive<Record<string, ScriptChoice>>({})
const problems = ref<ValidationProblem[]>([])
const failure = ref('')

const history = useRevisions('flows', () => props.flow)
const stored = computed(
  () => history.data.value?.pages.flatMap((page) => page.items) ?? [],
)
const storedNumber = computed(() =>
  revision.value ? Number(revision.value) : undefined,
)
const activeRevision = computed(
  () => stored.value.find((item) => item.active)?.revision,
)
const chosen = useFlowRevision(
  () => props.flow,
  () => storedNumber.value ?? activeRevision.value,
  () =>
    source.value === 'stored' &&
    (storedNumber.value ?? activeRevision.value) !== undefined,
)

const noDoc = loadFlow('')
const draftDoc = computed(() => props.doc ?? noDoc)
const sourceDoc = computed(() => {
  if (source.value === 'draft' || !chosen.data.value) return draftDoc.value
  return loadFlow(chosen.data.value.content)
})
const stepIds = computed(() => sourceDoc.value.graph.steps)
const used = computed(() => scriptsUsed(sourceDoc.value))

const targets = useTestTargets(
  () => props.flow,
  () => props.target === 'distribution' && !props.compact,
)
const suggested = computed(() => targets.data.value ?? [])
const effective = useDistributionFlows(
  distributionId,
  () => props.target === 'distribution',
)
const applies = computed(() =>
  effective.data.value?.flows.find((item) => item.flow === props.flow),
)

const reusable = useReuseRuns(
  () => props.flow,
  () => !props.compact,
)
const targetId = computed(() =>
  props.target === 'distribution'
    ? distributionId.value.trim()
    : props.target === 'dataset'
      ? datasetId.value.trim()
      : '',
)
const reuseOptions = computed(() => {
  const found = (reusable.data.value ?? []).filter(
    (run) =>
      !targetId.value ||
      run.distributionId === targetId.value ||
      run.datasetId === targetId.value,
  )
  return found.map((run) => ({
    value: run.id,
    label: t(
      run.id === props.last
        ? 'backoffice.pipelines.testRun.reuse.optionLast'
        : 'backoffice.pipelines.testRun.reuse.option',
      {
        id: run.id.slice(0, 8),
        trigger: t(triggerKeys[run.trigger]),
        target: runTargetOf(run, t).label,
        status: t(statusKeys[run.status]),
        date: format.dateTime(run.queuedAt),
      },
    ),
  }))
})
const reuseChoices = computed(() => [
  { value: '', label: t('backoffice.pipelines.testRun.reuse.none') },
  ...reuseOptions.value,
])
const stepChoices = computed(() => [
  { value: '', label: t('backoffice.pipelines.testRun.untilAll') },
  ...stepIds.value.map((step) => ({ value: step, label: step })),
])
const sourceChoices = computed(() => [
  { value: 'draft', label: t('backoffice.pipelines.testRun.sourceDraft') },
  { value: 'stored', label: t('backoffice.pipelines.testRun.sourceStored') },
])

const revisionOptions = computed(() => [
  { value: '', label: t('backoffice.pipelines.testRun.activeRevision') },
  ...stored.value.map((item) => ({
    value: String(item.revision),
    label: t('backoffice.pipelines.testRun.revisionOption', {
      revision: item.revision,
      message: item.message,
    }),
  })),
])

const overrides = computed(() => {
  const found: Record<string, NonNullable<ReturnType<typeof overrideOf>>> = {}
  for (const script of used.value) {
    const override = overrideOf(
      choices[script.name] ?? { kind: 'default' },
      drafts.get(script.name)?.content,
    )
    if (override) found[script.name] = override
  }
  return found
})
const forcedDry = computed(() =>
  mustBeDryRun(
    source.value === 'draft' ? { draft: draftDoc.value.text } : {},
    overrides.value,
  ),
)
const dryRun = computed(() => forcedDry.value || props.compact || !wet.value)
const params = computed(() => parseJsonObject(paramsText.value))
const paramsError = computed(() =>
  params.value.ok ? '' : issueText(t, params.value.error),
)

watch(targetId, () => {
  if (!reuseOptions.value.some((option) => option.value === reuseFrom.value)) {
    reuseFrom.value = ''
    rerun.value = []
  }
})
watch(reuseFrom, (run) => {
  if (!run) rerun.value = []
})

watch(
  used,
  (scripts) => {
    for (const script of scripts)
      if (!(script.name in choices)) choices[script.name] = { kind: 'default' }
  },
  { immediate: true },
)

const missingTarget = computed(() => {
  if (props.target === 'distribution' && !distributionId.value.trim())
    return t('backoffice.pipelines.testRun.missing.distribution')
  if (props.target === 'dataset' && !datasetId.value.trim())
    return t('backoffice.pipelines.testRun.missing.dataset')
  return ''
})
const blocked = computed(() => {
  if (props.syntaxError && source.value === 'draft')
    return t('backoffice.pipelines.testRun.missing.syntax')
  if (missingTarget.value) return missingTarget.value
  if (paramsError.value) return paramsError.value
  return ''
})

async function run() {
  problems.value = []
  failure.value = ''
  if (blocked.value || !params.value.ok) return
  try {
    const queued = await start.mutateAsync(
      testRunRequest({
        flow: props.flow,
        source:
          source.value === 'draft'
            ? { draft: draftDoc.value.text }
            : {
                ...(storedNumber.value ? { revision: storedNumber.value } : {}),
              },
        target: {
          ...(props.target === 'distribution'
            ? { distributionId: distributionId.value.trim() }
            : {}),
          ...(props.target === 'dataset'
            ? { datasetId: datasetId.value.trim() }
            : {}),
        },
        untilStep: untilStep.value,
        reuseFrom: reuseFrom.value,
        rerunSteps: rerun.value,
        dryRun: dryRun.value,
        ...(params.value.value ? { params: params.value.value } : {}),
        scripts: overrides.value,
      }),
    )
    emit('started', queued)
  } catch (error) {
    failure.value = errorText(error, t)
    problems.value = problemsOf(error)
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-4"
    :aria-label="t('backoffice.pipelines.testRun.title')"
    novalidate
    data-testid="test-run-form"
    @submit.prevent="run"
  >
    <div v-if="!compact" class="flex flex-col gap-2">
      <p id="test-source-label" class="text-body font-bold">
        {{ t('backoffice.pipelines.testRun.whatToRun') }}
      </p>
      <ChoiceChipGroup
        :model-value="source"
        :options="sourceChoices"
        labelledby="test-source-label"
        @update:model-value="source = $event === 'stored' ? 'stored' : 'draft'"
      />
      <div v-if="source === 'stored'" class="max-w-md">
        <FormField :label="t('backoffice.pipelines.testRun.revision')">
          <template #default="field">
            <Select
              v-bind="field"
              id="test-revision"
              v-model="revision"
              :label="t('backoffice.pipelines.testRun.revision')"
              :options="revisionOptions"
              block
            />
          </template>
        </FormField>
      </div>
    </div>

    <div v-if="target === 'distribution'" class="flex max-w-xl flex-col gap-1">
      <p v-if="compact" class="font-bold">
        {{ t('backoffice.pipelines.testRun.distribution') }}
        <span
          class="text-body-sm ml-1 font-mono font-normal"
          data-testid="fixed-target"
          >{{ distributionId }}</span
        >
      </p>
      <TextField
        v-else
        v-model="distributionId"
        :label="t('backoffice.pipelines.testRun.distribution')"
        mono
        required
        list="test-targets"
        :hint="t('backoffice.pipelines.testRun.distributionHint')"
      />
      <datalist v-if="!compact" id="test-targets">
        <option v-for="item in suggested" :key="item.id" :value="item.id">
          {{ item.title }}
        </option>
      </datalist>
      <p
        v-if="distributionId && effective.data.value"
        class="text-ink-muted text-body-sm"
        data-testid="binding-note"
      >
        <template v-if="applies">
          {{
            t('backoffice.pipelines.testRun.bindingApplies', {
              revision: applies.revision,
            })
          }}
        </template>
        <template v-else>
          {{ t('backoffice.pipelines.testRun.bindingNone') }}
        </template>
      </p>
    </div>
    <div v-else-if="target === 'dataset'" class="max-w-xl">
      <TextField
        v-model="datasetId"
        :label="t('backoffice.pipelines.testRun.dataset')"
        mono
        required
      />
    </div>
    <p v-else class="text-ink-muted text-body-sm">
      {{ t('backoffice.pipelines.testRun.wholeCatalog') }}
    </p>

    <div class="grid max-w-3xl gap-4 md:grid-cols-2">
      <SelectField
        v-model="untilStep"
        :label="t('backoffice.pipelines.testRun.until')"
        :options="stepChoices"
        :hint="t('backoffice.pipelines.testRun.untilHint')"
      />
      <FormField :label="t('backoffice.pipelines.testRun.writes')" group>
        <p v-if="compact" class="text-body-sm">
          {{ t('backoffice.pipelines.testRun.dryCompact') }}
        </p>
        <Checkbox
          v-else
          :model-value="dryRun"
          :label="t('backoffice.pipelines.testRun.dry')"
          :disabled="forcedDry"
          :emphasize-checked="false"
          @update:model-value="wet = !$event"
        />
        <p v-if="forcedDry && !compact" class="text-ink-muted text-body-sm">
          {{ t('backoffice.pipelines.testRun.forcedDry') }}
        </p>
        <p v-else-if="!dryRun && !compact" class="text-warning text-body-sm">
          {{ t('backoffice.pipelines.testRun.writesLikeReal') }}
        </p>
      </FormField>
    </div>

    <fieldset
      v-if="!compact"
      class="flex max-w-3xl flex-col gap-3"
      data-testid="reuse"
    >
      <legend class="mb-1 font-bold">
        {{ t('backoffice.pipelines.testRun.reuse.title') }}
      </legend>
      <SelectField
        v-model="reuseFrom"
        :label="t('backoffice.pipelines.testRun.reuse.label')"
        :options="reuseChoices"
        :hint="t('backoffice.pipelines.testRun.reuse.hint')"
      />
      <CheckboxGroup
        v-if="reuseFrom"
        v-model="rerun"
        :legend="t('backoffice.pipelines.testRun.reuse.rerun')"
        :options="stepIds.map((step) => ({ value: step, label: step }))"
      >
        <template #option="{ option }">
          <span class="text-body-sm font-mono">{{ option.label }}</span>
        </template>
      </CheckboxGroup>
    </fieldset>

    <fieldset
      v-if="!compact && used.length"
      class="flex max-w-3xl flex-col gap-3"
    >
      <legend class="mb-1 font-bold">
        {{ t('backoffice.pipelines.testRun.scripts') }}
      </legend>
      <ScriptChoiceRow
        v-for="script in used"
        :key="script.name"
        :model-value="choices[script.name] ?? { kind: 'default' }"
        :script="script"
        :draft="drafts.get(script.name)"
        @update:model-value="choices[script.name] = $event"
      />
    </fieldset>

    <details class="max-w-3xl">
      <summary class="cursor-pointer font-bold">
        {{ t('backoffice.pipelines.testRun.changeSettings') }}
      </summary>
      <div class="mt-2">
        <TextField
          v-model="paramsText"
          :label="t('backoffice.pipelines.testRun.settingsJson')"
          multiline
          mono
          :rows="3"
          :error="paramsError"
          :hint="
            t('backoffice.pipelines.testRun.settingsHint', {
              example: settingsExample,
            })
          "
        />
      </div>
    </details>

    <Alert v-if="failure" tone="danger" data-testid="test-run-failure">
      <p>{{ failure }}</p>
      <ul v-if="problems.length" class="mt-1 list-disc pl-5">
        <li v-for="problem in problems" :key="problem.path + problem.message">
          <span class="font-mono">{{ problem.path }}</span>:
          {{ problem.message }}
        </li>
      </ul>
    </Alert>
    <p v-if="blocked" class="text-ink-muted text-body-sm">{{ blocked }}</p>
    <div>
      <Button
        type="submit"
        variant="primary"
        :loading="start.isPending.value"
        :disabled="Boolean(blocked)"
      >
        {{
          start.isPending.value
            ? t('backoffice.pipelines.testRun.starting')
            : dryRun
              ? t('backoffice.pipelines.testRun.startDry')
              : t('backoffice.pipelines.testRun.start')
        }}
      </Button>
    </div>
  </form>
</template>
