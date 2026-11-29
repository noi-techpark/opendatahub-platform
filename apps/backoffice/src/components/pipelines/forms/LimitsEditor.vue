<script setup lang="ts">
import { Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import {
  BOUNDS,
  DEFAULT_TIMEOUT_SECONDS,
  setResources,
  setRetry,
  setTimeoutSeconds,
  type FlowDoc,
  type RetryPolicy,
  type StepResources,
} from '../../../flowdoc/index.ts'
import NumberField from './NumberField.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { stepRecord } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    problems?: MappedProblem[]
  }>(),
  { problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const DEFAULT_RETRY: RetryPolicy = { maxAttempts: 3, backoffSeconds: 60 }

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))

const step = computed(() => stepRecord(props.flow, props.stepId))
const retry = computed(() => {
  const value = step.value?.retry
  return typeof value === 'object' && value !== null
    ? (value as Partial<RetryPolicy>)
    : null
})
const resources = computed<StepResources>(() => {
  const value = step.value?.resources
  return typeof value === 'object' && value !== null
    ? (value as StepResources)
    : {}
})
const timeout = computed(() =>
  typeof step.value?.timeoutSeconds === 'number'
    ? step.value.timeoutSeconds
    : undefined,
)

const RESOURCE_FIELDS = computed(
  () =>
    [
      {
        name: 'memoryMB',
        label: t('backoffice.pipelines.forms.limits.memory'),
        unit: 'MB',
      },
      {
        name: 'cpuSeconds',
        label: t('backoffice.pipelines.forms.limits.cpu'),
        unit: t('backoffice.pipelines.forms.limits.seconds'),
      },
      {
        name: 'processes',
        label: t('backoffice.pipelines.forms.limits.processes'),
        unit: '',
      },
      {
        name: 'outputMB',
        label: t('backoffice.pipelines.forms.limits.output'),
        unit: 'MB',
      },
    ] as const,
)

function problemsFor(field: string) {
  return problemsAt(props.problems, props.stepId, field)
}

function toggleRetry(on: boolean) {
  edits.apply('retry', () =>
    setRetry(props.flow, props.stepId, on ? DEFAULT_RETRY : null),
  )
}

function editRetry(field: keyof RetryPolicy, value: number | null) {
  const base = { ...DEFAULT_RETRY, ...retry.value }
  edits.apply(`retry.${field}`, () =>
    setRetry(props.flow, props.stepId, {
      ...base,
      [field]: value ?? DEFAULT_RETRY[field],
    }),
  )
}

function editTimeout(value: number | null) {
  edits.apply('timeoutSeconds', () =>
    setTimeoutSeconds(props.flow, props.stepId, value),
  )
}

function editResource(name: keyof StepResources, value: number | null) {
  const next: StepResources = { ...resources.value, [name]: value ?? undefined }
  edits.apply(`resources.${name}`, () =>
    setResources(
      props.flow,
      props.stepId,
      Object.values(next).every((item) => item === undefined) ? null : next,
    ),
  )
}
</script>

<template>
  <div class="flex flex-col gap-6" data-section="limits">
    <fieldset class="flex flex-col gap-3">
      <legend class="text-body-lg mb-1 font-bold">
        {{ t('backoffice.pipelines.forms.limits.timeoutTitle') }}
      </legend>
      <NumberField
        :label="t('backoffice.pipelines.forms.limits.timeout')"
        :unit="t('backoffice.pipelines.forms.limits.seconds')"
        :model-value="timeout"
        :bounds="BOUNDS.timeoutSeconds"
        :placeholder="String(DEFAULT_TIMEOUT_SECONDS)"
        :hint="
          t('backoffice.pipelines.forms.limits.timeoutHint', {
            default: DEFAULT_TIMEOUT_SECONDS,
            min: BOUNDS.timeoutSeconds.min,
            max: BOUNDS.timeoutSeconds.max,
          })
        "
        :error="edits.errors.timeoutSeconds"
        :problems="problemsFor('timeoutSeconds')"
        @commit="editTimeout"
      />
    </fieldset>
    <fieldset class="flex flex-col gap-3" data-section="retry">
      <legend class="text-body-lg mb-1 font-bold">
        {{ t('backoffice.pipelines.forms.limits.retryTitle') }}
      </legend>
      <Checkbox
        :model-value="retry !== null"
        :label="t('backoffice.pipelines.forms.limits.retryLabel')"
        @update:model-value="toggleRetry"
      />
      <p
        v-if="edits.errors.retry"
        class="text-danger text-body-sm"
        role="alert"
      >
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ edits.errors.retry }}
      </p>
      <div v-if="retry" class="grid gap-3 md:grid-cols-2">
        <NumberField
          :label="t('backoffice.pipelines.forms.limits.attempts')"
          :model-value="retry.maxAttempts"
          :bounds="BOUNDS.retryMaxAttempts"
          :hint="
            t('backoffice.pipelines.forms.limits.attemptsHint', {
              min: BOUNDS.retryMaxAttempts.min,
              max: BOUNDS.retryMaxAttempts.max,
            })
          "
          :error="edits.errors['retry.maxAttempts']"
          :problems="problemsFor('retry.maxAttempts')"
          required
          @commit="editRetry('maxAttempts', $event)"
        />
        <NumberField
          :label="t('backoffice.pipelines.forms.limits.backoff')"
          :unit="t('backoffice.pipelines.forms.limits.seconds')"
          :model-value="retry.backoffSeconds"
          :bounds="BOUNDS.retryBackoffSeconds"
          :hint="
            t('backoffice.pipelines.forms.limits.backoffHint', {
              min: BOUNDS.retryBackoffSeconds.min,
              max: BOUNDS.retryBackoffSeconds.max,
            })
          "
          :error="edits.errors['retry.backoffSeconds']"
          :problems="problemsFor('retry.backoffSeconds')"
          required
          @commit="editRetry('backoffSeconds', $event)"
        />
      </div>
    </fieldset>
    <fieldset class="flex flex-col gap-3" data-section="resources">
      <legend class="text-body-lg mb-1 font-bold">
        {{ t('backoffice.pipelines.forms.limits.resourcesTitle') }}
      </legend>
      <p class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.forms.limits.resourcesHint') }}
      </p>
      <div class="grid gap-3 md:grid-cols-2">
        <NumberField
          v-for="field in RESOURCE_FIELDS"
          :key="field.name"
          :label="field.label"
          :unit="field.unit"
          :model-value="resources[field.name]"
          :bounds="BOUNDS[field.name]"
          :error="edits.errors[`resources.${field.name}`]"
          :problems="problemsFor(`resources.${field.name}`)"
          @commit="editResource(field.name, $event)"
        />
      </div>
    </fieldset>
  </div>
</template>
