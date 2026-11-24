<script setup lang="ts">
import { Select } from '@odh/design-system'
import { isLocale, languageNames } from '@opendatahub/i18n'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const { t } = useMessages()
const locale = useLocale()
const options = computed(() =>
  locale.available.map((value) => ({
    value,
    label: languageNames[value],
  })),
)

function choose(value: string | undefined): void {
  if (isLocale(value)) locale.set(value)
}
</script>

<template>
  <Select
    :label="t('shell.language.label')"
    :options="options"
    :model-value="locale.current.value"
    @update:model-value="choose"
  />
</template>
