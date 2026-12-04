<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { changelogMessages } from '@opendatahub/i18n'
import { FormField, TextInput } from 'opendatahub-vue-design'
import { computed, nextTick, useId, watch } from 'vue'
import {
  resolveSubject,
  subjectLabels,
  type SubjectRegistry,
} from '../../core/changelog/index.ts'
import type { ChangelogSubjectType } from '../../core/types.ts'

/**
 * A text field that names a record of the catalog: a datalist of `name · type` labels, or an id
 * typed out. The text is resolved again whenever the registry changes, so text typed before it
 * loads still names its record. With `clearOnPick` each resolved record is emitted as `pick` and
 * the field empties; without it the resolved key is the model.
 */
const props = defineProps<{
  registry: SubjectRegistry
  lang: Locale
  label: string
  hideLabel?: boolean
  placeholder?: string
  hint?: string
  error?: string
  size?: 'md' | 'lg'
  disabled?: boolean
  /** Offers and resolves records of this type only; an id alone then names one. */
  type?: ChangelogSubjectType
  clearOnPick?: boolean
}>()

const emit = defineEmits<{ pick: [key: string] }>()
const text = defineModel<string>('text', { default: '' })
const key = defineModel<string | undefined>()

const listId = useId()
const typeLabel = (type: ChangelogSubjectType) =>
  changelogMessages[props.lang].subjectTypes[type]
const labels = computed(() => subjectLabels(props.registry.options, typeLabel))
const offered = computed(() =>
  props.registry.options.filter(
    (option) => !props.type || option.type === props.type,
  ),
)

const resolve = () =>
  resolveSubject(text.value, props.registry, labels.value, props.type)

async function picked(resolved: string) {
  emit('pick', resolved)
  // Picking from the list writes the label into the field first; emptying it in the same tick
  // would be undone by that write.
  await nextTick()
  text.value = ''
}

// What the person types decides the key, unresolved included.
watch(text, () => {
  const resolved = resolve()
  if (!props.clearOnPick) key.value = resolved
  else if (resolved) void picked(resolved)
})

// A registry that arrives later resolves text typed before it, and never undoes a key it cannot
// confirm: a stored subject keeps its id until the person changes the text.
watch([() => props.registry, () => props.type, labels], () => {
  const resolved = resolve()
  if (!resolved) return
  if (!props.clearOnPick) key.value = resolved
  else void picked(resolved)
})
</script>

<template>
  <TextInput
    v-if="hideLabel"
    v-model="text"
    :label="label"
    hide-label
    :size="size"
    :list="listId"
    autocomplete="off"
    :disabled="disabled"
    :placeholder="placeholder"
  >
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
  </TextInput>
  <FormField v-else v-slot="field" :label="label" :hint="hint" :error="error">
    <TextInput
      v-bind="field"
      v-model="text"
      :size="size"
      :list="listId"
      autocomplete="off"
      :disabled="disabled"
      :placeholder="placeholder"
    />
  </FormField>
  <datalist :id="listId">
    <option
      v-for="option in offered"
      :key="option.key"
      :value="labels.get(option.key)"
    />
  </datalist>
</template>
