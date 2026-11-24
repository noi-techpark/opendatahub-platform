<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { ValueType } from '../../../flowdoc/index.ts'
import GroupedSelect, {
  type GroupedOption,
  type OptionGroup,
} from './GroupedSelect.vue'
import {
  acceptedBy,
  candidateLabel,
  groupCandidates,
  type RefCandidate,
} from './references.ts'

const props = withDefaults(
  defineProps<{
    id: string
    // The reference path without `${}`; empty when nothing is chosen.
    modelValue: string
    candidates: RefCandidate[]
    // Only values of this type are offered.
    expected?: ValueType
    invalid?: boolean
    describedby?: string
    placeholder?: string
  }>(),
  {
    expected: undefined,
    invalid: false,
    describedby: undefined,
    placeholder: undefined,
  },
)

const emit = defineEmits<{ pick: [path: string] }>()

const { t } = useMessages()

const groups = computed(() =>
  groupCandidates(acceptedBy(props.candidates, props.expected), t),
)

function typeText(candidate: RefCandidate): string {
  return candidate.type === 'any' ? '' : ` (${candidate.type})`
}

const optionGroups = computed<OptionGroup[]>(() =>
  groups.value.map((group) => ({
    key: group.group,
    label: group.label,
    options: group.items.map((item) => ({
      value: item.path,
      label: `${candidateLabel(item, t)}${typeText(item)}`,
    })),
  })),
)

const offered = computed(() =>
  groups.value.some((group) =>
    group.items.some((item) => item.path === props.modelValue),
  ),
)

const leading = computed<GroupedOption[]>(() => [
  {
    value: '',
    label:
      props.placeholder ?? t('backoffice.pipelines.forms.reference.choose'),
  },
  ...(props.modelValue !== '' && !offered.value
    ? [
        {
          value: props.modelValue,
          label: t('backoffice.pipelines.forms.reference.notOffered', {
            path: props.modelValue,
          }),
        },
      ]
    : []),
])
</script>

<template>
  <GroupedSelect
    :id="id"
    :model-value="modelValue"
    :options="leading"
    :groups="optionGroups"
    :invalid="invalid"
    :describedby="describedby"
    @update:model-value="emit('pick', $event)"
  />
</template>
