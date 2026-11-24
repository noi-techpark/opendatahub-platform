<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import {
  DataTable,
  SmartLink,
  Tag,
  focusRing,
  type DataTableColumn,
} from '@odh/design-system'
import {
  isArchived,
  labelIn,
  langOf,
  localized,
  toolsFor,
  type DistributionSummary,
  type Tool,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { lifecycleTones } from '../presentation.ts'

const props = defineProps<{
  distributions: DistributionSummary[]
  tools: Tool[]
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.dataset.columns.name'),
    class: 'w-[34%]',
    mobile: 'title',
  },
  {
    key: 'format',
    label: t('discovery.dataset.columns.format'),
    mobile: 'meta',
  },
  { key: 'nature', label: t('discovery.dataset.columns.type'), mobile: 'meta' },
  {
    key: 'lifecycle',
    label: t('discovery.dataset.columns.lifecycle'),
    mobile: 'field',
  },
])

const rows = computed(() =>
  props.distributions.map((distribution) => ({
    id: distribution.id,
    name: labelIn(distribution.title, lang.value) ?? distribution.id,
    lang: langOf(distribution.title, lang.value),
    format: labels.standard(distribution.standard.name),
    nature: labels.nature(distribution.nature),
    lifecycle: distribution.lifecycle,
    archived: isArchived(distribution),
    tools: toolsFor(props.tools, distribution),
  })),
)

const toolName = (tool: Tool) => localized(tool.detail, lang.value).title

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
</script>

<template>
  <DataTable
    :caption="t('discovery.dataset.distributionsLabel')"
    row-key="id"
    :columns="columns"
    :rows="rows"
    actions-class="w-64"
    :actions-label="t('discovery.dataset.columns.actions')"
  >
    <template #cell-name="{ row }">
      <SmartLink
        :href="href(row.id)"
        :lang="row.lang"
        :class="['block font-bold hover:underline', focusRing]"
      >
        {{ row.name }}
      </SmartLink>
      <span class="text-body-sm text-ink-muted block break-all font-mono">
        {{ row.id }}
      </span>
    </template>
    <template #cell-lifecycle="{ row }">
      <Tag :tone="lifecycleTones[row.lifecycle]">
        {{ labels.lifecycle(row.lifecycle) }}
      </Tag>
    </template>
    <template #actions="{ row }">
      <span class="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <SmartLink
          v-for="entry in row.tools"
          :key="entry.tool.id"
          :href="entry.href"
          :class="['text-body-sm underline underline-offset-2', focusRing]"
        >
          {{ toolName(entry.tool) }}
        </SmartLink>
        <SmartLink
          :href="href(row.id)"
          :aria-label="
            t('discovery.dataset.openDistribution', { name: row.name })
          "
          :class="[
            'rounded-control hover:bg-surface-muted inline-flex size-8 items-center justify-center',
            focusRing,
          ]"
        >
          <ArrowRight class="size-4" aria-hidden="true" />
        </SmartLink>
      </span>
    </template>
  </DataTable>
</template>
