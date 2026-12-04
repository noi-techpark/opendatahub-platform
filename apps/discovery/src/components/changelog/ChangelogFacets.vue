<script setup lang="ts">
import { Checkbox, FilterGroup } from 'opendatahub-vue-design'
import {
  changelogKinds,
  changelogSeverities,
  type ChangelogKind,
  type ChangelogList,
  type ChangelogSeverity,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

const props = defineProps<{
  kinds: ChangelogKind[]
  severities: ChangelogSeverity[]
  facets: ChangelogList['facets'] | undefined
}>()

const emit = defineEmits<{
  toggle: [field: 'kind' | 'severity', value: string, on: boolean]
}>()

const { t } = useMessages()

// The catalog leaves out a value no entry has; it is still offered, at 0.
const countOf = (field: 'kind' | 'severity', value: string) =>
  props.facets?.[field].find((facet) => facet.value === value)?.count ?? 0

const groups = [
  {
    field: 'kind',
    titleKey: 'discovery.changelog.kindGroup',
    values: changelogKinds,
  },
  {
    field: 'severity',
    titleKey: 'discovery.changelog.severityGroup',
    values: changelogSeverities,
  },
] as const

const labelOf = (field: 'kind' | 'severity', value: string) =>
  field === 'kind'
    ? t(`changelog.kinds.${value as ChangelogKind}`)
    : t(`changelog.severities.${value as ChangelogSeverity}`)

const chosen = (field: 'kind' | 'severity', value: string) =>
  field === 'kind'
    ? props.kinds.includes(value as ChangelogKind)
    : props.severities.includes(value as ChangelogSeverity)
</script>

<template>
  <div class="flex flex-col gap-6">
    <FilterGroup
      v-for="group in groups"
      :key="group.field"
      :title="t(group.titleKey)"
    >
      <ul class="flex flex-col gap-2">
        <li v-for="value in group.values" :key="value">
          <Checkbox
            :label="labelOf(group.field, value)"
            :count="countOf(group.field, value)"
            emphasize-checked
            :model-value="chosen(group.field, value)"
            @update:model-value="
              (on: boolean) => emit('toggle', group.field, value, on)
            "
          />
        </li>
      </ul>
    </FilterGroup>
  </div>
</template>
