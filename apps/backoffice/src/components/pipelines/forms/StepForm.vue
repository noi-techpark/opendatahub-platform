<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import ConditionsEditor from './ConditionsEditor.vue'
import FinallyEditor from './FinallyEditor.vue'
import ForEachEditor from './ForEachEditor.vue'
import InputsEditor from './InputsEditor.vue'
import LimitsEditor from './LimitsEditor.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { referenceCandidates, stepRecord } from './references.ts'
import StepIdentityEditor from './StepIdentityEditor.vue'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    stepTypes: StepType[]
    scripts?: string[]
    problems?: MappedProblem[]
  }>(),
  { scripts: () => [], problems: () => [] },
)

// The edited document; the caller keeps it and passes it back as `flow`.
const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()

const step = computed(() => stepRecord(props.flow, props.stepId))

// Edits splice the text, so they need YAML that parses and holds no anchors.
const lockedBy = computed(() => {
  if (props.flow.syntaxProblems.length > 0) {
    return t('backoffice.pipelines.forms.yamlError', {
      message: props.flow.syntaxProblems[0]!.message,
    })
  }
  return props.flow.unsupported
})

const finallyStep = computed(() => step.value?.finally === true)
const candidates = computed(() =>
  referenceCandidates(props.flow, props.stepId, props.stepTypes),
)
const whenCandidates = computed(() =>
  referenceCandidates(props.flow, props.stepId, props.stepTypes, {
    includeOutcome: finallyStep.value,
  }),
)
const hasStopIf = computed(() => Array.isArray(step.value?.stopIf))
const stopCandidates = computed(() =>
  referenceCandidates(props.flow, props.stepId, props.stepTypes, {
    includeSelf: true,
    withoutItem: true,
  }),
)

const takesAnyInput = computed(
  () =>
    step.value?.kind === 'script' ||
    !props.stepTypes.some((type) => type.uses === step.value?.uses),
)

const waitsFor = computed(() => props.flow.graph.dependencies(props.stepId))
const wholeStep = computed(() =>
  problemsAt(props.problems, props.stepId, '').filter(
    (problem) => problem.field === '',
  ),
)

const advancedFields = [
  'forEach',
  'when',
  'stopIf',
  'finally',
  'retry',
  'timeoutSeconds',
  'resources',
]

// Advanced stays closed until the step uses one of its settings or one of them has a problem.
const usesAdvanced = computed(() =>
  advancedFields.some((field) => {
    const value = step.value?.[field]
    return value !== undefined && value !== false && value !== null
  }),
)
const advancedProblem = computed(() =>
  props.problems.some(
    (problem) =>
      problem.stepId === props.stepId &&
      advancedFields.some(
        (field) =>
          problem.field === field ||
          problem.field.startsWith(`${field}.`) ||
          problem.field.startsWith(`${field}[`),
      ),
  ),
)
const advancedOpen = ref(usesAdvanced.value || advancedProblem.value)
watch(advancedProblem, (now) => {
  if (now) advancedOpen.value = true
})

function update(flow: FlowDoc) {
  emit('update:flow', flow)
}
</script>

<template>
  <section
    v-if="step"
    class="flex flex-col gap-6"
    :aria-label="t('backoffice.pipelines.forms.step.label', { id: stepId })"
    :data-step-form="stepId"
  >
    <Alert v-if="lockedBy" tone="warning">
      {{ t('backoffice.pipelines.forms.locked', { reason: lockedBy }) }}
    </Alert>
    <ul v-if="wholeStep.length > 0" class="text-danger text-body-sm">
      <li v-for="problem in wholeStep" :key="problem.message">
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ problem.message }}
      </li>
    </ul>
    <fieldset :disabled="lockedBy !== null" class="flex flex-col gap-6">
      <StepIdentityEditor
        :flow="flow"
        :step-id="stepId"
        :step-types="stepTypes"
        :scripts="scripts"
        :problems="problems"
        @update:flow="update"
      />
      <p v-if="waitsFor.length > 0" class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.forms.step.waitsFor') }}
        <span class="font-mono">{{ waitsFor.join(', ') }}</span>.
      </p>
      <InputsEditor
        :flow="flow"
        :step-id="stepId"
        :step-types="stepTypes"
        :candidates="candidates"
        :allow-add="takesAnyInput"
        :problems="problems"
        @update:flow="update"
      />
      <details
        class="advanced border-line rounded-control flex flex-col gap-6 border p-3"
        data-section="advanced"
        :open="advancedOpen"
        @toggle="advancedOpen = ($event.target as HTMLDetailsElement).open"
      >
        <summary class="cursor-pointer font-bold">
          {{ t('backoffice.pipelines.forms.step.advanced') }}
          <span class="text-ink-muted font-normal">
            {{ t('backoffice.pipelines.forms.step.advancedHint') }}
          </span>
        </summary>
        <div class="mt-4 flex flex-col gap-6">
          <ForEachEditor
            v-if="!finallyStep"
            :flow="flow"
            :step-id="stepId"
            :candidates="candidates"
            :problems="problems"
            @update:flow="update"
          />
          <ConditionsEditor
            :flow="flow"
            :step-id="stepId"
            list="when"
            :candidates="whenCandidates"
            :problems="problems"
            @update:flow="update"
          />
          <ConditionsEditor
            v-if="!finallyStep || hasStopIf"
            :flow="flow"
            :step-id="stepId"
            list="stopIf"
            :candidates="stopCandidates"
            :problems="problems"
            @update:flow="update"
          />
          <FinallyEditor
            :flow="flow"
            :step-id="stepId"
            :problems="problems"
            @update:flow="update"
          />
          <LimitsEditor
            :flow="flow"
            :step-id="stepId"
            :problems="problems"
            @update:flow="update"
          />
        </div>
      </details>
    </fieldset>
  </section>
  <p v-else class="text-ink-muted text-body-sm" role="status">
    {{ t('backoffice.pipelines.forms.step.missing', { id: stepId }) }}
  </p>
</template>
