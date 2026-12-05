<script setup lang="ts">
import {
  Button,
  Checkbox,
  FormField,
  Select,
  TextInput,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, reactive, ref, watch } from 'vue'
import type { Condition, ConditionOperator } from '../../../flowdoc/index.ts'
import {
  buildCondition,
  draftOf,
  emptyDraft,
  OPERATORS,
  OPERATOR_LABELS,
  type ConditionDraft,
} from './condition-draft.ts'
import SearchSelect from '../../form/SearchSelect.vue'
import FieldShell from './FieldShell.vue'
import { issueText } from './messages.ts'
import type { MappedProblem } from './problems.ts'
import type { RefCandidate } from './references.ts'

const props = withDefaults(
  defineProps<{
    // Null for a row the author is still filling in.
    condition: Condition | null
    candidates: RefCandidate[]
    label: string
    error?: string
    problems?: MappedProblem[]
  }>(),
  { error: '', problems: () => [] },
)

const emit = defineEmits<{ change: [condition: Condition]; remove: [] }>()

const { t } = useMessages()
const draft = reactive<ConditionDraft>(
  props.condition ? draftOf(props.condition) : { ...emptyDraft },
)
const local = ref('')

watch(
  () => props.condition,
  (condition) => {
    if (condition) {
      Object.assign(draft, draftOf(condition))
      local.value = ''
    }
  },
  { deep: true },
)

const info = computed(() =>
  props.candidates.find((candidate) => candidate.path === draft.field.trim()),
)
const choices = computed(() => info.value?.choices)
const fieldType = computed(() => info.value?.type ?? 'any')
const picks = computed(() =>
  draft.value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== ''),
)
const listed = computed(
  () => draft.operator === 'in' || draft.operator === 'notIn',
)
const numeric = computed(
  () => draft.operator === 'greaterThan' || draft.operator === 'lessThan',
)

const operators = computed(() =>
  OPERATORS.map((operator) => ({
    value: operator,
    label: t(OPERATOR_LABELS[operator]),
  })),
)
const existsChoices = computed(() => [
  { value: 'true', label: t('backoffice.pipelines.forms.condition.isSet') },
  { value: 'false', label: t('backoffice.pipelines.forms.condition.isNotSet') },
])
const valueChoices = computed(() => [
  { value: '', label: t('backoffice.pipelines.forms.condition.choose') },
  ...(choices.value ?? []).map((choice) => ({
    value: String(choice),
    label: String(choice),
  })),
])
const fieldOptions = computed(() =>
  props.candidates.map((candidate) => ({
    value: candidate.path,
    label: candidate.path,
    ...(candidate.type === 'any' ? {} : { description: candidate.type }),
  })),
)
const valueHint = computed(() => {
  if (listed.value) return t('backoffice.pipelines.forms.condition.hintList')
  if (numeric.value) return t('backoffice.pipelines.forms.condition.hintNumber')
  return t('backoffice.pipelines.forms.literal.hintAny')
})

function submit() {
  const built = buildCondition(draft, fieldType.value, choices.value)
  if (built.kind === 'error') {
    local.value = issueText(t, built.issue)
    return
  }
  local.value = ''
  if (built.kind === 'ok') {
    emit('change', built.condition)
  }
}

function setField(value: string | undefined) {
  draft.field = value ?? ''
  submit()
}

function setValue(value: string | undefined) {
  draft.value = value ?? ''
  submit()
}

function setOperator(value: string | undefined) {
  const operator = (value ?? 'equals') as ConditionOperator
  const wasExists = draft.operator === 'exists'
  draft.operator = operator
  if (operator === 'exists') {
    draft.value = 'true'
  } else if (wasExists) {
    draft.value = ''
  }
  submit()
}

function togglePick(choice: string, on: boolean) {
  const next = picks.value.filter((item) => item !== choice)
  if (on) {
    next.push(choice)
  }
  draft.value = next.join(', ')
  submit()
}
</script>

<template>
  <fieldset
    class="border-line rounded-control flex flex-col gap-2 border p-3"
    :data-condition="label"
  >
    <legend class="sr-only">{{ label }}</legend>
    <div class="grid gap-2 md:grid-cols-[2fr_1fr_2fr]">
      <FieldShell
        :label="t('backoffice.pipelines.forms.condition.field', { label })"
      >
        <template #default="{ id: fieldId, describedby, labelledby }">
          <SearchSelect
            :id="fieldId"
            :model-value="draft.field || undefined"
            :label="t('backoffice.pipelines.forms.condition.field', { label })"
            :options="fieldOptions"
            allow-custom
            block
            spellcheck="false"
            class="font-mono"
            :aria-describedby="describedby"
            :aria-labelledby="labelledby"
            @update:model-value="setField"
          />
        </template>
      </FieldShell>
      <FieldShell
        :label="t('backoffice.pipelines.forms.condition.operator', { label })"
      >
        <template #default="{ id: fieldId }">
          <Select
            :id="fieldId"
            :model-value="draft.operator"
            :label="
              t('backoffice.pipelines.forms.condition.operator', { label })
            "
            :options="operators"
            block
            @update:model-value="setOperator"
          />
        </template>
      </FieldShell>
      <FieldShell
        v-if="draft.operator === 'exists'"
        :label="t('backoffice.pipelines.forms.condition.value', { label })"
      >
        <template #default="{ id: fieldId }">
          <Select
            :id="fieldId"
            :model-value="draft.value"
            :label="t('backoffice.pipelines.forms.condition.value', { label })"
            :options="existsChoices"
            block
            @update:model-value="setValue"
          />
        </template>
      </FieldShell>
      <FormField
        v-else-if="listed && choices"
        :label="t('backoffice.pipelines.forms.condition.values', { label })"
        group
      >
        <div class="flex flex-col gap-1">
          <Checkbox
            v-for="choice in choices"
            :key="String(choice)"
            :label="String(choice)"
            :model-value="picks.includes(String(choice))"
            @update:model-value="togglePick(String(choice), $event)"
          />
        </div>
      </FormField>
      <FieldShell
        v-else-if="choices"
        :label="t('backoffice.pipelines.forms.condition.value', { label })"
        :error="local"
      >
        <template #default="{ id: fieldId, describedby, invalid }">
          <Select
            :id="fieldId"
            :model-value="draft.value"
            :label="t('backoffice.pipelines.forms.condition.value', { label })"
            :options="valueChoices"
            block
            :aria-describedby="describedby"
            :aria-invalid="invalid ? true : undefined"
            @update:model-value="setValue"
          />
        </template>
      </FieldShell>
      <FieldShell
        v-else
        :label="t('backoffice.pipelines.forms.condition.value', { label })"
        :hint="valueHint"
        :error="local"
      >
        <template #default="{ id: fieldId, describedby, invalid }">
          <TextInput
            :id="fieldId"
            v-model="draft.value"
            :inputmode="numeric ? 'decimal' : undefined"
            :invalid="invalid"
            :aria-describedby="describedby"
            @change="submit"
          />
        </template>
      </FieldShell>
    </div>
    <ul
      v-if="error || problems.length > 0"
      class="text-danger text-body-sm flex flex-col"
      role="group"
      :aria-label="
        t('backoffice.pipelines.forms.condition.problems', { label })
      "
    >
      <li v-if="error" role="alert">
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ error }}
      </li>
      <li v-for="problem in problems" :key="problem.path + problem.message">
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ problem.message }}
      </li>
    </ul>
    <div>
      <Button
        variant="danger"
        size="sm"
        :aria-label="
          t('backoffice.pipelines.forms.condition.remove', { label })
        "
        @click="emit('remove')"
      >
        {{ t('backoffice.pipelines.forms.remove') }}
      </Button>
    </div>
  </fieldset>
</template>
