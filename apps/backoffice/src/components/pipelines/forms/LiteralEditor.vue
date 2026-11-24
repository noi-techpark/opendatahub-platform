<script setup lang="ts">
import { Select, TextInput } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import TextArea from '../../form/TextArea.vue'
import FieldShell from './FieldShell.vue'
import {
  LIST_EXAMPLE,
  literalText,
  OBJECT_EXAMPLE,
  parseLiteral,
  type LiteralType,
} from './literals.ts'
import { issueText } from './messages.ts'
import type { MappedProblem } from './problems.ts'

const props = withDefaults(
  defineProps<{
    label: string
    type: LiteralType
    modelValue?: unknown
    hint?: string
    error?: string
    problems?: MappedProblem[]
    required?: boolean
  }>(),
  {
    modelValue: undefined,
    hint: '',
    error: '',
    problems: () => [],
    required: false,
  },
)

// `undefined` is a cleared value.
const emit = defineEmits<{ commit: [value: unknown] }>()

const { t } = useMessages()
const text = ref(literalText(props.modelValue, props.type))
const local = ref('')

watch(
  () => [props.modelValue, props.type] as const,
  () => {
    text.value = literalText(props.modelValue, props.type)
    local.value = ''
  },
)

const multiline = computed(
  () => props.type === 'list' || props.type === 'object',
)

const typeHint = computed(() => {
  switch (props.type) {
    case 'list':
      return t('backoffice.pipelines.forms.literal.hintList', {
        example: LIST_EXAMPLE,
      })
    case 'object':
      return t('backoffice.pipelines.forms.literal.hintObject', {
        example: OBJECT_EXAMPLE,
      })
    case 'any':
      return t('backoffice.pipelines.forms.literal.hintAny')
    case 'file':
      return t('backoffice.pipelines.forms.literal.hintFile')
    default:
      return ''
  }
})

const booleans = computed(() => [
  { value: '', label: t('backoffice.pipelines.forms.literal.notSet') },
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
])

function commit() {
  const parsed = parseLiteral(text.value, props.type)
  if (!parsed.ok) {
    local.value = issueText(t, parsed.issue)
    return
  }
  local.value = ''
  emit('commit', parsed.value)
}

function choose(value: string | undefined) {
  text.value = value ?? ''
  commit()
}
</script>

<template>
  <FieldShell
    :label="label"
    :hint="hint || typeHint"
    :error="local || error"
    :problems="problems"
    :required="required"
  >
    <template #default="{ id, describedby, invalid }">
      <Select
        v-if="type === 'boolean'"
        :id="id"
        :model-value="text"
        :label="label"
        :options="booleans"
        block
        :aria-describedby="describedby"
        :aria-invalid="invalid ? true : undefined"
        @update:model-value="choose"
      />
      <TextArea
        v-else-if="multiline"
        :id="id"
        v-model="text"
        :rows="4"
        spellcheck="false"
        class="text-body-sm font-mono"
        :invalid="invalid"
        :aria-describedby="describedby"
        @change="commit"
      />
      <TextInput
        v-else
        :id="id"
        v-model="text"
        :inputmode="
          type === 'integer'
            ? 'numeric'
            : type === 'number'
              ? 'decimal'
              : undefined
        "
        :disabled="type === 'file'"
        :invalid="invalid"
        :aria-describedby="describedby"
        @change="commit"
      />
    </template>
  </FieldShell>
</template>
