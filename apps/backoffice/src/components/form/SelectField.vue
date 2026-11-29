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
        :disabled="disabled"
        @update:model-value="(value) => (model = value as T)"
      />
    </template>
  </FormField>
</template>
