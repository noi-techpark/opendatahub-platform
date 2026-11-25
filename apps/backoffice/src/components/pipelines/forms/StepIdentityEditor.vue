<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import {
  MAX_STEP_NAME,
  updateStep,
  type FlowDoc,
  type StepKind,
} from '../../../flowdoc/index.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import EditText from './EditText.vue'
import FieldShell from './FieldShell.vue'
import GroupedSelect, { type OptionGroup } from './GroupedSelect.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { categoryLabel, categoryOrder } from './reference-words.ts'
import { stepRecord } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    stepTypes: StepType[]
    // Names of the scripts a `script` step can run.
    scripts?: string[]
    problems?: MappedProblem[]
  }>(),
  { scripts: () => [], problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))

const step = computed(() => stepRecord(props.flow, props.stepId))
const kind = computed(
  () => (step.value?.kind as StepKind | undefined) ?? 'builtin',
)
const uses = computed(() => String(step.value?.uses ?? ''))
const name = computed(() => String(step.value?.name ?? ''))

const selected = computed(() =>
  props.stepTypes.find((type) => type.uses === uses.value),
)
const groups = computed<OptionGroup[]>(() =>
  categoryOrder.flatMap((category) => {
    const types = props.stepTypes
      .filter((type) => type.category === category)
      .sort((a, b) => a.title.localeCompare(b.title))
    return types.length > 0
      ? [
          {
            key: category,
            label: categoryLabel(category, t),
            options: types.map((type) => ({
              value: type.uses,
              label: type.title,
            })),
          },
        ]
      : []
  }),
)
const unknown = computed(() =>
  selected.value
    ? []
    : [
        {
          value: uses.value,
          label: t('backoffice.pipelines.forms.identity.unknown', {
            uses: uses.value,
          }),
        },
      ],
)
const placeholder = computed(
  () => selected.value?.title ?? (kind.value === 'script' ? uses.value : ''),
)

function problemsFor(field: string) {
  return problemsAt(props.problems, props.stepId, field)
}

function rename(value: string) {
  edits.apply('name', () =>
    updateStep(props.flow, props.stepId, { name: value.trim() }),
  )
}

// The kind follows the step type: choosing a type of another kind changes both.
function changeUses(value: string) {
  const type = props.stepTypes.find((candidate) => candidate.uses === value)
  edits.apply('uses', () =>
    updateStep(props.flow, props.stepId, {
      uses: value.trim(),
      ...(type && type.kind !== kind.value ? { kind: type.kind } : {}),
    }),
  )
}
</script>

<template>
  <div class="flex flex-col gap-3" data-section="identity">
    <EditText
      :label="t('backoffice.pipelines.forms.identity.name')"
      :model-value="name"
      :maxlength="MAX_STEP_NAME"
      :placeholder="placeholder"
      :hint="t('backoffice.pipelines.forms.identity.nameHint')"
      :error="edits.errors.name"
      :problems="problemsFor('name')"
      @commit="rename"
    />
    <EditText
      v-if="kind === 'script'"
      :label="t('backoffice.pipelines.forms.identity.script')"
      :hint="
        t('backoffice.pipelines.forms.identity.scriptHint', {
          example: 'name@3',
        })
      "
      :model-value="uses"
      :suggestions="scripts"
      mono
      :error="edits.errors.uses"
      :problems="problemsFor('uses')"
      @commit="changeUses"
    />
    <FieldShell
      v-else
      :label="t('backoffice.pipelines.forms.identity.uses')"
      :hint="selected?.summary"
      :error="edits.errors.uses"
      :problems="problemsFor('uses')"
    >
      <template #default="{ id, describedby, invalid }">
        <GroupedSelect
          :id="id"
          :model-value="uses"
          :options="unknown"
          :groups="groups"
          :invalid="invalid"
          :describedby="describedby"
          @update:model-value="changeUses"
        />
      </template>
    </FieldShell>
  </div>
</template>
