<script setup lang="ts">
import { CollectionCard, type CollectionTag } from 'opendatahub-vue-design'
import {
  coverageYears,
  localized,
  type CollectionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { accessLooks, lifecycleTones } from '../presentation.ts'

const props = defineProps<{ collection: CollectionSummary }>()

const { t } = useMessages()
const { lang, date } = useContentLanguage()
const labels = useLabels()

// Static is the default and gets no tag.
const specialNatures = ['realtime', 'archive'] as const

const text = computed(() => localized(props.collection.detail, lang.value))

// Open data says nothing: a tag appears only where a person has to act or take care.

const tags = computed<CollectionTag[]>(() => {
  const { access, lifecycle, natures } = props.collection
  const look = access && accessLooks[access]
  return [
    ...(access && look ? [{ ...look, label: labels.access(access) }] : []),
    ...(lifecycle === 'beta' || lifecycle === 'deprecated'
      ? [
          {
            label: labels.lifecycle(lifecycle),
            tone: lifecycleTones[lifecycle],
          },
        ]
      : []),
    ...specialNatures
      .filter((nature) => natures.includes(nature))
      .map((nature) => ({
        label: labels.nature(nature),
        tone: 'outline' as const,
      })),
  ]
})

const meta = computed(() => {
  const updated = date(props.collection.modified)
  const from = coverageYears(props.collection.temporal).from
  return [
    updated ? t('discovery.card.updated', { date: updated }) : '',
    from === undefined ? '' : t('discovery.card.dataFrom', { year: from }),
  ]
    .filter(Boolean)
    .join(' · ')
})

const datasets = (count: number) =>
  count === 1
    ? t('discovery.card.datasetOne')
    : t('discovery.card.datasets', { count })
</script>

<template>
  <CollectionCard
    :data-tour="`collection-card-${collection.id}`"
    :title="text.title"
    :title-lang="text.lang"
    :description-lang="text.lang"
    :href="`/collections/${encodeURIComponent(collection.id)}`"
    :category="collection.categories.map(labels.category).join(' · ')"
    :description="text.description"
    :tags="tags"
    :dataset-count="collection.datasetCount"
    :dataset-types="collection.standards.map(labels.standard)"
    type-chips
    :datasets-label="datasets"
    :meta="meta"
    :previewable="false"
    :bookmarkable="false"
  />
</template>
