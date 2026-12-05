<script setup lang="ts">
import { Textarea, TextInput } from 'opendatahub-vue-design'
import { computed, ref, watch } from 'vue'
import SearchSelect from '../../form/SearchSelect.vue'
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
    /** Values to offer while typing; given, the field is a searchable select that still takes any text. */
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
    suggestions: undefined,
  },
)

const emit = defineEmits<{ commit: [value: string] }>()

// What the author typed stays in the field when the document refuses it, next to the reason.
const text = ref(props.modelValue)

const suggestionOptions = computed(() =>
  (props.suggestions ?? []).map((item) => ({ value: item, label: item })),
)

function choose(value: string | undefined) {
  text.value = value ?? ''
  emit('commit', text.value)
}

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
    <template #default="{ id, describedby, labelledby, invalid }">
      <Textarea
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
      <SearchSelect
        v-else-if="suggestions"
        :id="id"
        :model-value="text || undefined"
        :label="label"
        :options="suggestionOptions"
        allow-custom
        block
        :placeholder="placeholder"
        :maxlength="maxlength"
        :spellcheck="mono ? false : undefined"
        :invalid="invalid"
        :aria-describedby="describedby"
        :aria-labelledby="labelledby"
        :class="mono && 'font-mono'"
        @update:model-value="choose"
      />
      <TextInput
        v-else
        :id="id"
        v-model="text"
        :maxlength="maxlength"
        :placeholder="placeholder"
        :spellcheck="mono ? false : undefined"
        :invalid="invalid"
        :aria-describedby="describedby"
        :class="mono && 'text-body-sm font-mono'"
        @change="emit('commit', text)"
      />
    </template>
  </FieldShell>
</template>
