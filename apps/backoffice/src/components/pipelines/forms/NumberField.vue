<script setup lang="ts">
import { TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { Bounds } from '../../../flowdoc/index.ts'
import FieldShell from './FieldShell.vue'
import type { MappedProblem } from './problems.ts'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue?: number
    bounds: Bounds
    unit?: string
    hint?: string
    error?: string
    problems?: MappedProblem[]
    required?: boolean
    placeholder?: string
  }>(),
  {
    modelValue: undefined,
    unit: '',
    hint: '',
    error: '',
    problems: () => [],
    required: false,
    placeholder: '',
  },
)

// `null` clears the field; a value is always a whole number inside the bounds.
const emit = defineEmits<{ commit: [value: number | null] }>()

const { t } = useMessages()

const text = ref(props.modelValue === undefined ? '' : String(props.modelValue))
const local = ref('')

watch(
  () => props.modelValue,
  (value) => {
    text.value = value === undefined ? '' : String(value)
    local.value = ''
  },
)

const caption = computed(() =>
  props.unit
    ? t('backoffice.pipelines.forms.number.withUnit', {
        label: props.label,
        unit: props.unit,
      })
    : props.label,
)
const range = computed(() =>
  t('backoffice.pipelines.forms.number.range', {
    min: props.bounds.min,
    max: props.bounds.max,
  }),
)

function commit() {
  const entered = String(text.value).trim()
  if (entered === '') {
    if (props.required) {
      local.value = t('backoffice.pipelines.forms.number.required')
      return
    }
    local.value = ''
    emit('commit', null)
    return
  }
  const value = Number(entered)
  if (!Number.isInteger(value)) {
    local.value = t('backoffice.pipelines.forms.literal.wholeNumber')
    return
  }
  if (value < props.bounds.min || value > props.bounds.max) {
    local.value = t('backoffice.pipelines.forms.number.between', {
      min: props.bounds.min,
      max: props.bounds.max,
    })
    return
  }
  local.value = ''
  emit('commit', value)
}
</script>

<template>
  <FieldShell
    :label="caption"
    :hint="hint || range"
    :error="local || error"
    :problems="problems"
    :required="required"
  >
    <template #default="{ id, describedby, invalid }">
      <TextInput
        :id="id"
        v-model="text"
        type="number"
        inputmode="numeric"
        step="1"
        :min="bounds.min"
        :max="bounds.max"
        :placeholder="placeholder"
        :invalid="invalid"
        :aria-describedby="describedby"
        @change="commit"
      />
    </template>
  </FieldShell>
</template>
