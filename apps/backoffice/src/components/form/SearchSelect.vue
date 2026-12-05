<script setup lang="ts">
import { Select, type SelectOption } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

/**
 * The design system's searchable Select with the list's own texts in the current language; the
 * other props of Select and every attribute pass through.
 */
const model = defineModel<string>()

defineProps<{
  label: string
  options: SelectOption[]
  /** The options are suggestions: any typed text may be kept. */
  allowCustom?: boolean
}>()

const { template } = useMessages()
</script>

<template>
  <Select
    v-model="model"
    :label="label"
    :options="options"
    searchable
    :allow-custom="allowCustom"
    :empty-text="template('common.select.noMatches')"
    :custom-label="template('common.select.useTyped')"
    :more-label="template('common.select.more')"
    :clear-label="template('common.select.clear')"
  />
</template>
