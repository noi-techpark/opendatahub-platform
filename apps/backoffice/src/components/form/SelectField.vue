<script setup lang="ts" generic="T extends string">
import { FormField, Select } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

const model = defineModel<T>({ required: true })

defineProps<{
  label: string
  options: { value: T; label: string }[]
  hint?: string
  optional?: boolean
  required?: boolean
  disabled?: boolean
  error?: string
  /** Where the open list is attached, as Select's `to`; inside a popover, the popover itself. */
  to?: string | HTMLElement
}>()

const { t } = useMessages()
</script>

<template>
  <FormField
    :label="label"
    :hint="hint"
    :error="error || undefined"
    :optional="optional"
    :optional-label="t('backoffice.editor.optional')"
  >
    <template #default="field">
      <Select
        v-bind="field"
        :model-value="model"
        :label="label"
        :options="options"
        block
        :to="to"
        :disabled="disabled"
        @update:model-value="(value) => (model = value as T)"
      />
    </template>
  </FormField>
</template>
