<script setup lang="ts">
import { FormField } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { MappedProblem } from './problems.ts'

const props = withDefaults(
  defineProps<{
    label: string
    hint?: string
    // The message of an edit the document refused.
    error?: string
    // What the engine's validation found at this field.
    problems?: MappedProblem[]
    required?: boolean
  }>(),
  { hint: '', error: '', problems: () => [], required: false },
)

const { t } = useMessages()

const caption = computed(() =>
  props.required
    ? t('backoffice.pipelines.forms.required', { label: props.label })
    : props.label,
)
const message = computed(() =>
  [props.error, ...props.problems.map((problem) => problem.message)]
    .filter(Boolean)
    .join(' '),
)
</script>

<template>
  <FormField
    :label="caption"
    :hint="hint || undefined"
    :error="message || undefined"
  >
    <template #default="field">
      <slot
        :id="field.id"
        :describedby="field['aria-describedby']"
        :labelledby="field['aria-labelledby']"
        :invalid="field['aria-invalid'] === true"
      />
    </template>
  </FormField>
</template>
