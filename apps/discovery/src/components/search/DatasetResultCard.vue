<script setup lang="ts">
import { SmartLink, Tag } from '@odh/design-system'
import {
  coverageYears,
  hasTimeSeries,
  localized,
  type DatasetSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { lifecycleTones, stretchedLink } from '../presentation.ts'

const props = defineProps<{ dataset: DatasetSummary }>()

const { t } = useMessages()
const { lang, date } = useContentLanguage()
const labels = useLabels()

const text = computed(() => localized(props.dataset.detail, lang.value))
const href = computed(() => `/datasets/${encodeURIComponent(props.dataset.id)}`)
const formats = computed(() => props.dataset.standards.map(labels.standard))
const count = computed(() =>
  props.dataset.distributionCount === 1
    ? t('discovery.card.distributionOne')
    : t('discovery.card.distributions', {
        count: props.dataset.distributionCount,
      }),
)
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
</script>

<template>
  <article
    class="border-line hover:border-line-strong rounded-control bg-surface relative flex h-full flex-col border p-5 transition-colors"
  >
    <ul v-if="dataset.categories.length" class="flex flex-wrap gap-x-3 gap-y-1">
      <li v-for="category in dataset.categories" :key="category">
        <Tag tone="plain">{{ labels.category(category) }}</Tag>
      </li>
    </ul>
    <h3 class="text-title-sm mt-2.5" :lang="text.lang">
      <SmartLink :href="href" :class="stretchedLink">{{
        text.title
      }}</SmartLink>
    </h3>
    <ul class="mt-2.5 flex flex-wrap gap-1.5">
      <li>
        <Tag :tone="dataset.closed ? 'warning' : 'success'">
          {{
            dataset.closed
              ? t('discovery.access.closed')
              : t('discovery.access.open')
          }}
        </Tag>
      </li>
      <li v-if="dataset.lifecycle">
        <Tag :tone="lifecycleTones[dataset.lifecycle]">
          {{ labels.lifecycle(dataset.lifecycle) }}
        </Tag>
      </li>
      <li v-if="hasTimeSeries(dataset)">
        <Tag tone="outline">{{ t('discovery.timeSeries') }}</Tag>
      </li>
    </ul>
    <p
      v-if="text.description"
      class="text-body text-ink-muted mt-2.5 line-clamp-3"
      :lang="text.lang"
    >
      {{ text.description }}
    </p>
    <div class="mt-auto pt-4">
      <div class="border-line text-body-sm flex flex-col gap-1 border-t pt-2.5">
        <p>
          <strong>{{ count }}</strong>
          <template v-for="format in formats" :key="format">
            · {{ format }}
          </template>
        </p>
        <p v-if="meta" class="text-ink-muted">{{ meta }}</p>
      </div>
    </div>
  </article>
</template>
