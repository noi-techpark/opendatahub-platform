<script setup lang="ts">
import { LinkBlock } from '@odh/design-system'
import { tableUrl } from '@odh/widgets/core'
import type { Options, TableButton, TableFilter } from '@odh/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'

const props = defineProps<{ options: Options }>()

const { t } = useMessages()
const environment = useWidgetEnvironment()

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? value : [])

const label = computed(
  () => text(props.options.label) || t('dashboard.widgets.link.defaultLabel'),
)
const dataset = computed(() => text(props.options.dataset))
const button = computed<TableButton>(() => ({
  label: label.value,
  dataset: dataset.value,
  filters: list<TableFilter>(props.options.filters),
  rawFilter: text(props.options.rawFilter),
  columns: list<string>(props.options.columns),
  sort: text(props.options.sort),
}))
const href = computed(() => {
  const origin = environment.toolOrigins.databrowser
  return origin && dataset.value ? tableUrl(origin, button.value) : null
})
const note = computed(() => {
  if (!dataset.value) return t('dashboard.widgets.link.notSet')
  if (!environment.toolOrigins.databrowser) {
    return t('dashboard.widgets.link.noDatabrowser')
  }
  return href.value ? dataset.value : t('dashboard.widgets.link.invalid')
})
</script>

<template>
  <LinkBlock
    :label="label"
    :href="href ?? undefined"
    :title="text(options.title) || undefined"
    :note="note"
  />
</template>
