<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import {
  DataTable,
  SmartLink,
  StatusIndicator,
  focusRing,
  type DataTableColumn,
  type StatusTone,
} from '@odh/design-system'
import {
  isArchived,
  labelIn,
  langOf,
  mediaLabel,
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'

const props = defineProps<{ distributions: DistributionSummary[] }>()

const { t } = useMessages()
const { lang, date } = useContentLanguage()
const labels = useLabels()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.dataset.columns.name'),
    class: 'w-[27%]',
    mobile: 'title',
  },
  {
    key: 'format',
    label: t('discovery.dataset.columns.format'),
    class: 'w-[19%]',
    mobile: 'meta',
  },
  {
    key: 'nature',
    label: t('discovery.dataset.columns.type'),
    class: 'w-[12%]',
    mobile: 'meta',
  },
  {
    key: 'lifecycle',
    label: t('discovery.dataset.columns.lifecycle'),
    class: 'w-[21%]',
    mobile: 'field',
  },
  {
    key: 'updated',
    label: t('discovery.dataset.columns.updated'),
    mobile: 'meta',
  },
])

const tones = {
  supported: 'success',
  beta: 'warning',
  deprecated: 'danger',
  retired: 'muted',
} as const satisfies Record<DistributionSummary['lifecycle'], StatusTone>

const rows = computed(() =>
  props.distributions.map((distribution) => ({
    id: distribution.id,
    name: labelIn(distribution.title, lang.value) ?? distribution.id,
    lang: langOf(distribution.title, lang.value),
    sub: [distribution.standard.version, distribution.standard.entity]
      .filter(Boolean)
      .join(' · '),
    format: `${labels.standard(distribution.standard.name)} · ${mediaLabel(distribution.mediaType)}`,
    nature: labels.nature(distribution.nature),
    lifecycle: distribution.lifecycle,
    status: labels.lifecycle(
      isArchived(distribution) ? 'retired' : distribution.lifecycle,
    ),
    updated: date(distribution.modified) || '—',
  })),
)

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
</script>

<template>
  <DataTable
    :caption="t('discovery.dataset.distributionsLabel')"
    row-key="id"
    :columns="columns"
    :rows="rows"
    actions-class="w-14"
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
      <span
        v-if="row.sub"
        class="text-body-sm text-ink-muted mt-0.5 block font-normal"
      >
        {{ row.sub }}
      </span>
    </template>
    <template #cell-nature="{ row, placement }">
      <span :class="placement === 'cell' ? 'text-tag uppercase' : ''">
        {{ row.nature }}
      </span>
    </template>
    <template #cell-lifecycle="{ row }">
      <StatusIndicator :tone="tones[row.lifecycle]">
        {{ row.status }}
      </StatusIndicator>
    </template>
    <template #cell-updated="{ value }">
      <span class="text-ink-muted">{{ value }}</span>
    </template>
    <template #actions="{ row }">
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
    </template>
  </DataTable>
</template>
