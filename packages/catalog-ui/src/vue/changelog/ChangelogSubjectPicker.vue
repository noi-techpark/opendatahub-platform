<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { changelogMessages, selectMessages } from '@opendatahub/i18n'
import { FormField, Select, type SelectOption } from 'opendatahub-vue-design'
import { computed, nextTick, ref, type Component } from 'vue'
import {
  parseSubjectKey,
  resolveSubject,
  subjectChoices,
  type SubjectRegistry,
} from '../../core/changelog/index.ts'
import type { ChangelogSubjectType } from '../../core/types.ts'

/**
 * A searchable select that names a record of the catalog, listed by name with its type. While a
 * type's list is unavailable an id may be typed instead, and the catalog decides on save whether it
 * names a record. With `clearOnPick` each record is emitted as `pick` and the field empties; without
 * it the record's `type:id` key is the model and `text` its name.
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
  icon?: Component
  disabled?: boolean
  /** Offers and resolves records of this type only; an id alone then names one. */
  type?: ChangelogSubjectType
  clearOnPick?: boolean
}>()

const emit = defineEmits<{ pick: [key: string] }>()
const text = defineModel<string>('text', { default: '' })
const key = defineModel<string | undefined>()

const messages = computed(() => changelogMessages[props.lang])
const typeLabel = (type: ChangelogSubjectType) =>
  messages.value.subjectTypes[type]

const offered = computed(() =>
  subjectChoices(
    props.registry.options.filter(
      (option) => !props.type || option.type === props.type,
    ),
    typeLabel,
  ),
)
const labels = computed(
  () => new Map(offered.value.map((choice) => [choice.value, choice.label])),
)

// A stored key the registry does not list (gone, or not read yet) keeps showing the name it had.
const options = computed<SelectOption[]>(() => {
  const current = props.clearOnPick ? undefined : key.value
  if (!current || labels.value.has(current)) return offered.value
  const type = props.type ?? parseSubjectKey(current)?.type
  const kept = {
    value: current,
    label: text.value || current,
    ...(type ? { description: typeLabel(type) } : {}),
  }
  return [kept, ...offered.value]
})

// With `clearOnPick` the select holds a pick only until it is emitted.
const picked = ref<string>()
// Typed text that names no record stays in the field, so the person sees what to correct.
const unresolved = ref<string>()

const list = computed(() => selectMessages[props.lang])
const select = computed(() => ({
  modelValue: props.clearOnPick
    ? picked.value
    : (key.value ?? unresolved.value),
  label: props.label,
  options: options.value,
  searchable: true,
  allowCustom: props.type
    ? props.registry.unavailable.includes(props.type)
    : props.registry.unavailable.length > 0,
  clearable: !props.clearOnPick,
  block: true,
  size: props.size,
  icon: props.icon,
  disabled: props.disabled,
  placeholder: props.placeholder,
  emptyText: list.value.noMatches,
  customLabel: list.value.useTyped,
  moreLabel: list.value.more,
  clearLabel: list.value.clear,
}))

function resolve(value: string) {
  if (options.value.some((option) => option.value === value)) return value
  return resolveSubject(value, props.registry, labels.value, props.type)
}

function choose(value: string | undefined) {
  const resolved = value === undefined ? undefined : resolve(value)
  if (!props.clearOnPick) {
    key.value = resolved
    unresolved.value = resolved ? undefined : value
    text.value =
      options.value.find((option) => option.value === resolved)?.label ??
      value ??
      ''
    return
  }
  picked.value = value
  if (!resolved) return
  emit('pick', resolved)
  // The select draws the pick first; emptying it in the same tick would leave the label in the field.
  void nextTick(() => (picked.value = undefined))
}
</script>

<template>
  <FormField
    v-if="!hideLabel"
    v-slot="field"
    :label="label"
    :hint="hint"
    :error="error"
  >
    <Select v-bind="{ ...select, ...field }" @update:model-value="choose" />
  </FormField>
  <Select v-else v-bind="select" @update:model-value="choose" />
</template>
