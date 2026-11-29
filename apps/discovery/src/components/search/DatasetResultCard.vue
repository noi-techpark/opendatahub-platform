<script setup lang="ts">
import { DatasetCard, type DatasetTag } from 'opendatahub-vue-design'
import {
  coverageYears,
  localized,
  type DatasetSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { lifecycleTones } from '../presentation.ts'

const props = defineProps<{ dataset: DatasetSummary }>()

const { t } = useMessages()
const { lang, date } = useContentLanguage()
const labels = useLabels()

// Static is the default and gets no tag.
const specialNatures = ['realtime', 'archive'] as const

const text = computed(() => localized(props.dataset.detail, lang.value))

const tags = computed<DatasetTag[]>(() => [
  {
    label: props.dataset.closed
      ? t('discovery.access.closed')
      : t('discovery.access.open'),
    tone: props.dataset.closed ? 'warning' : 'success',
  },
  ...(props.dataset.lifecycle && props.dataset.lifecycle !== 'supported'
    ? [
        {
          label: labels.lifecycle(props.dataset.lifecycle),
          tone: lifecycleTones[props.dataset.lifecycle],
        },
      ]
    : []),
  ...specialNatures
    .filter((nature) => props.dataset.natures.includes(nature))
    .map((nature) => ({
      label: labels.nature(nature),
      tone: 'outline' as const,
    })),
])

const meta = computed(() => {
  const updated = date(props.dataset.modified)
  const from = coverageYears(props.dataset.temporal).from
  return [
    updated ? t('discovery.card.updated', { date: updated }) : '',
    from === undefined ? '' : t('discovery.card.dataFrom', { year: from }),
  ]
    .filter(Boolean)
    .join(' · ')
})

const distributions = (count: number) =>
  count === 1
    ? t('discovery.card.distributionOne')
    : t('discovery.card.distributions', { count })
</script>

<template>
  <DatasetCard
    :title="text.title"
    :title-lang="text.lang"
    :description-lang="text.lang"
    :href="`/datasets/${encodeURIComponent(dataset.id)}`"
    :category="dataset.categories.map(labels.category).join(' · ')"
    :description="text.description"
    :tags="tags"
    :distribution-count="dataset.distributionCount"
    :distribution-types="dataset.standards.map(labels.standard)"
    :distributions-label="distributions"
    :meta="meta"
    :previewable="false"
    :bookmarkable="false"
  />
</template>
