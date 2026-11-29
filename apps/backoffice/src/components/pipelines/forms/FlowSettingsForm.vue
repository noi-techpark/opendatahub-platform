<script setup lang="ts">
import { Alert, Select } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import {
  BOUNDS,
  DEFAULT_STEP_CONCURRENCY,
  setConcurrency,
  setDescription,
  setSlice,
  SLICES,
  type FlowConcurrency,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import EditText from './EditText.vue'
import FieldShell from './FieldShell.vue'
import NumberField from './NumberField.vue'
import ParamsEditor from './ParamsEditor.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{ flow: FlowDoc; problems?: MappedProblem[] }>(),
  { problems: () => [] },
)

// The edited document; the caller keeps it and passes it back as `flow`.
const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))

const lockedBy = computed(() => {
  if (props.flow.syntaxProblems.length > 0) {
    return t('backoffice.pipelines.forms.yamlError', {
      message: props.flow.syntaxProblems[0]!.message,
    })
  }
  return props.flow.unsupported
})

const description = computed(() =>
  String(props.flow.definition?.description ?? ''),
)
const concurrency = computed<FlowConcurrency>(() => {
  const value = props.flow.definition?.concurrency
  return typeof value === 'object' && value !== null
    ? (value as FlowConcurrency)
    : {}
})

function problemsFor(field: string) {
  return problemsAt(props.problems, null, field)
}

const slice = computed(() => String(props.flow.definition?.slice ?? ''))

const sliceOptions = computed(() => [
  {
    value: '',
    label: t('backoffice.pipelines.forms.settings.ownName'),
  },
  ...SLICES.map((name) => ({ value: name, label: name })),
])

function editSlice(value: string | undefined) {
  edits.apply('slice', () => setSlice(props.flow, value || null))
}

function editDescription(value: string) {
  edits.apply('description', () => setDescription(props.flow, value.trim()))
}

function editConcurrency(field: keyof FlowConcurrency, value: number | null) {
  const next: FlowConcurrency = {
    ...concurrency.value,
    [field]: value ?? undefined,
  }
  edits.apply(`concurrency.${field}`, () =>
    setConcurrency(
      props.flow,
      next.runs === undefined && next.steps === undefined ? null : next,
    ),
  )
}
</script>

<template>
  <section
    class="flex flex-col gap-6"
    :aria-label="t('backoffice.pipelines.forms.settings.label')"
  >
    <Alert v-if="lockedBy" tone="warning">
      {{ t('backoffice.pipelines.forms.locked', { reason: lockedBy }) }}
    </Alert>
    <fieldset :disabled="lockedBy !== null" class="flex flex-col gap-6">
      <EditText
        :label="t('backoffice.pipelines.forms.settings.description')"
        :hint="t('backoffice.pipelines.forms.settings.descriptionHint')"
        multiline
        :model-value="description"
        :error="edits.errors.description"
        :problems="problemsFor('description')"
        @commit="editDescription"
      />
      <FieldShell
        :label="t('backoffice.pipelines.forms.settings.slice')"
        :hint="t('backoffice.pipelines.forms.settings.sliceHint')"
        :error="edits.errors.slice"
      >
        <template #default="{ id, describedby, invalid }">
          <Select
            :id="id"
            :model-value="slice"
            :label="t('backoffice.pipelines.forms.settings.slice')"
            :options="sliceOptions"
            block
            :aria-describedby="describedby"
            :aria-invalid="invalid ? true : undefined"
            @update:model-value="editSlice"
          />
        </template>
      </FieldShell>
      <fieldset class="flex flex-col gap-3">
        <legend class="text-body-lg mb-1 font-bold">
          {{ t('backoffice.pipelines.forms.settings.concurrency') }}
        </legend>
        <div class="grid gap-3 md:grid-cols-2">
          <NumberField
            :label="t('backoffice.pipelines.forms.settings.runs')"
            :model-value="concurrency.runs"
            :bounds="BOUNDS.concurrencyRuns"
            :hint="
              t('backoffice.pipelines.forms.settings.runsHint', {
                min: BOUNDS.concurrencyRuns.min,
                max: BOUNDS.concurrencyRuns.max,
              })
            "
            :error="edits.errors['concurrency.runs']"
            :problems="problemsFor('concurrency.runs')"
            @commit="editConcurrency('runs', $event)"
          />
          <NumberField
            :label="t('backoffice.pipelines.forms.settings.steps')"
            :model-value="concurrency.steps"
            :bounds="BOUNDS.concurrencySteps"
            :placeholder="String(DEFAULT_STEP_CONCURRENCY)"
            :hint="
              t('backoffice.pipelines.forms.settings.stepsHint', {
                default: DEFAULT_STEP_CONCURRENCY,
                min: BOUNDS.concurrencySteps.min,
                max: BOUNDS.concurrencySteps.max,
              })
            "
            :error="edits.errors['concurrency.steps']"
            :problems="problemsFor('concurrency.steps')"
            @commit="editConcurrency('steps', $event)"
          />
        </div>
      </fieldset>
      <ParamsEditor
        :flow="flow"
        :problems="problems"
        @update:flow="emit('update:flow', $event)"
      />
    </fieldset>
  </section>
</template>
