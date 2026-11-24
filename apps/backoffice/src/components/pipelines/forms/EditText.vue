<script setup lang="ts">
import { TextInput } from '@odh/design-system'
import { ref, watch } from 'vue'
import TextArea from '../../form/TextArea.vue'
import FieldShell from './FieldShell.vue'
import type { MappedProblem } from './problems.ts'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue: string
    hint?: string
    error?: string
    problems?: MappedProblem[]
    required?: boolean
    multiline?: boolean
    rows?: number
    mono?: boolean
    maxlength?: number
    placeholder?: string
    suggestions?: string[]
  }>(),
  {
    hint: '',
    error: '',
    problems: () => [],
    required: false,
    multiline: false,
    rows: 3,
    mono: false,
    maxlength: undefined,
    placeholder: '',
    suggestions: () => [],
  },
)

const emit = defineEmits<{ commit: [value: string] }>()

// What the author typed stays in the field when the document refuses it, next to the reason.
const text = ref(props.modelValue)

watch(
  () => props.modelValue,
  (value) => {
    text.value = value
  },
)
</script>

<template>
  <FieldShell
    :label="label"
    :hint="hint"
    :error="error"
    :problems="problems"
    :required="required"
  >
    <template #default="{ id, describedby, invalid }">
      <TextArea
        v-if="multiline"
        :id="id"
        v-model="text"
        :rows="rows"
        :maxlength="maxlength"
        :placeholder="placeholder"
        spellcheck="false"
        :invalid="invalid"
        :aria-describedby="describedby"
        :class="mono && 'text-body-sm font-mono'"
        @change="emit('commit', text)"
      />
      <TextInput
        v-else
        :id="id"
        v-model="text"
        :maxlength="maxlength"
        :placeholder="placeholder"
        :list="suggestions.length > 0 ? `${id}-suggestions` : undefined"
        :spellcheck="mono ? false : undefined"
        :invalid="invalid"
        :aria-describedby="describedby"
        :class="mono && 'text-body-sm font-mono'"
        @change="emit('commit', text)"
      />
      <datalist v-if="suggestions.length > 0" :id="`${id}-suggestions`">
        <option v-for="item in suggestions" :key="item" :value="item" />
      </datalist>
    </template>
  </FieldShell>
</template>
