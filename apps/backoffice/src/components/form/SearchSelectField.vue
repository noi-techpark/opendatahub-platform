<script setup lang="ts">
import { FormField, type SelectOption } from 'opendatahub-vue-design'
import SearchSelect from './SearchSelect.vue'

/** A labelled searchable select; the model is an empty string while nothing is chosen or typed. */
const model = defineModel<string>({ required: true })
const emit = defineEmits<{
  /** The text as typed, for a search on the server. */
  search: [text: string]
}>()

defineProps<{
  label: string
  options: SelectOption[]
  hint?: string
  error?: string
  required?: boolean
  /** The options are suggestions: any typed text may be kept. */
  allowCustom?: boolean
  mono?: boolean
  /** Where the open list is attached, as Select's `to`; inside a popover, the popover itself. */
  to?: string | HTMLElement
}>()
</script>

<template>
  <FormField
    :label="label"
    :hint="hint || undefined"
    :error="error || undefined"
  >
    <template #default="field">
      <SearchSelect
        v-bind="field"
        :model-value="model || undefined"
        :label="label"
        :options="options"
        :allow-custom="allowCustom"
        :required="required"
        block
        :to="to"
        :class="{ 'font-mono': mono }"
        @update:model-value="model = $event ?? ''"
        @search="emit('search', $event)"
      />
    </template>
  </FormField>
</template>
