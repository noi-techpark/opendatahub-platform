<script setup lang="ts">
import {
  CopyButton,
  FactList,
  MetadataBlock,
  SmartLink,
  Tag,
  focusRing,
  type FactItem,
  type MetadataSection,
} from 'opendatahub-vue-design'
import {
  groupTimeseries,
  httpUrl,
  humanize,
  labelIn,
  langOf,
  schemaFacts,
  schemaRows,
  validBbox,
  type Dataset,
  type DataServiceSummary,
  type Distribution,
  type DistributionSchema,
  type DistributionSummary,
  type Part,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import AboutPanel from './AboutPanel.vue'
import OtherDistributions from './OtherDistributions.vue'
import PartsTable from './PartsTable.vue'
import CoveragePanel from '../extent/CoveragePanel.vue'
import RecentChanges from '../changelog/RecentChanges.vue'
import ProviderList from './ProviderList.vue'
import ReachabilityLine from './ReachabilityLine.vue'
import TimeseriesSection from './TimeseriesSection.vue'

const props = defineProps<{
  distribution: Distribution
  dataset: Dataset | undefined
  siblings: DistributionSummary[]
  service: DataServiceSummary | undefined
  schema: DistributionSchema | null | undefined
  parts: Part[]
  hasMoreParts: boolean
  loadingParts: boolean
}>()

defineEmits<{ moreParts: [] }>()

const { t } = useMessages()
const { lang, number } = useContentLanguage()
const labels = useLabels()

const enhancement = computed(() => props.distribution.enhancement)
const isArchive = computed(() => props.distribution.nature === 'archive')
const base = computed(
  () => `/distributions/${encodeURIComponent(props.distribution.id)}`,
)

const timeseriesCount = computed(
  () => groupTimeseries(enhancement.value.timeseries ?? []).length,
)

const sections = computed<MetadataSection[]>(() => {
  const dataset = props.dataset
  return [
    { id: 'endpoints', title: t('discovery.distribution.sections.endpoints') },
    {
      id: 'providers',
      title: t('discovery.distribution.sections.providers'),
      count: props.distribution.providers.length,
    },
    ...(timeseriesCount.value
      ? [
          {
            id: 'timeseries',
            title: t('discovery.distribution.timeseries.title'),
            count: timeseriesCount.value,
          },
        ]
      : []),
    ...(dataset
      ? [
          {
            id: 'keywords',
            title: t('discovery.distribution.sections.keywords'),
            count: dataset.tags.length,
          },
          {
            id: 'categories',
            title: t('discovery.distribution.sections.categories'),
            preview: dataset.categories.map(labels.category).join(' · '),
          },
          {
            id: 'services',
            title: t('discovery.distribution.sections.services'),
            count: dataset.dataServices.length,
          },
        ]
      : []),
  ]
})

// The first two sections say who the data is from and where it is; the series are what a person came for.
const openSections = ['endpoints', 'providers', 'timeseries']

// Addresses are shown as they are written, so both are monospace; both are links, so both are the link colour.
const addressLink = [
  'text-accent text-body-sm break-all font-mono underline underline-offset-2',
  focusRing,
]

const accessURL = computed(() => httpUrl(props.distribution.accessURL))
const documentation = computed(() =>
  httpUrl(props.service?.endpointDescription),
)

const endpoint = computed<FactItem[]>(() => [
  {
    label: t('discovery.distribution.endpoints.url'),
    value: props.distribution.accessURL,
    mono: true,
  },
  {
    label: t('discovery.distribution.endpoints.mediaType'),
    value: props.distribution.mediaType,
    mono: true,
  },
  ...(props.service
    ? [
        {
          label: t('discovery.distribution.endpoints.service'),
          value: labelIn(props.service.title, lang.value) ?? props.service.id,
        },
      ]
    : []),
  ...(documentation.value
    ? [
        {
          label: t('discovery.distribution.endpoints.documentation'),
          value: documentation.value,
        },
      ]
    : []),
])

const bbox = computed(() =>
  validBbox(enhancement.value.bbox) ? enhancement.value.bbox : undefined,
)

const dictionary = computed(() =>
  props.schema ? schemaFacts(schemaRows(props.schema.fields)) : undefined,
)

const others = computed(() =>
  props.siblings.filter((sibling) => sibling.id !== props.distribution.id),
)
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
    <div class="min-w-0">
      <div>
        <ReachabilityLine
          :health="distribution.health"
          :probe="distribution.latestProbe"
          :unreachable-since="distribution.unreachableSince"
        />
      </div>

      <div class="mt-7">
        <MetadataBlock :sections="sections" :default-open="openSections">
          <template #endpoints>
            <FactList variant="wide" :items="endpoint">
              <template #value="{ item }">
                <span
                  v-if="item.value === distribution.accessURL && accessURL"
                  class="flex items-start gap-1"
                >
                  <SmartLink :href="accessURL" :class="addressLink">
                    {{ item.value }}
                  </SmartLink>
                  <CopyButton
                    icon-only
                    class="shrink-0"
                    :value="distribution.accessURL"
                    :label="t('discovery.distribution.getData.copyAddress')"
                    :copied-label="t('discovery.distribution.copied')"
                    :failed-label="t('discovery.distribution.copyFailed')"
                  />
                </span>
                <SmartLink
                  v-else-if="item.value === documentation && documentation"
                  :href="documentation"
                  :class="addressLink"
                >
                  {{ item.value }}
                </SmartLink>
                <span
                  v-else
                  :class="item.mono ? 'text-body-sm break-all font-mono' : ''"
                >
                  {{ item.value }}
                </span>
              </template>
            </FactList>
          </template>
          <template #providers>
            <p class="text-body text-ink-muted mb-3">
              {{ t('discovery.distribution.providerList.hint') }}
            </p>
            <ProviderList
              :providers="distribution.providers"
              :distribution-id="distribution.id"
            />
          </template>
          <template #timeseries>
            <TimeseriesSection :series="enhancement.timeseries ?? []" />
          </template>
          <template #keywords>
            <ul class="flex flex-wrap gap-2">
              <li v-for="tag in dataset?.tags ?? []" :key="tag">
                <Tag tone="muted">{{ humanize(tag) }}</Tag>
              </li>
            </ul>
          </template>
          <template #categories>
            <p class="text-body">
              {{ (dataset?.categories ?? []).map(labels.category).join(' · ') }}
            </p>
          </template>
          <template #services>
            <ul class="text-body flex flex-col gap-1.5">
              <li v-for="entry in dataset?.dataServices ?? []" :key="entry.id">
                <span :lang="langOf(entry.title, lang)">{{
                  labelIn(entry.title, lang)
                }}</span>
              </li>
            </ul>
          </template>
        </MetadataBlock>
      </div>

      <section v-if="isArchive" class="mt-10" aria-labelledby="parts">
        <h2 id="parts" class="text-kpi mb-3">
          {{ t('discovery.distribution.parts.title') }}
        </h2>
        <p v-if="!parts.length" class="text-body text-ink-muted">
          {{ t('discovery.distribution.parts.none') }}
        </p>
        <PartsTable
          v-else
          :parts="parts"
          :has-more="hasMoreParts"
          :loading-more="loadingParts"
          @more="$emit('moreParts')"
        />
      </section>

      <section
        v-if="dictionary && dictionary.fields"
        class="mt-10"
        aria-labelledby="dictionary"
      >
        <h2 id="dictionary" class="text-kpi mb-2">
          {{ t('discovery.distribution.dictionary.title') }}
        </h2>
        <p class="text-body">
          {{
            t('discovery.distribution.dictionary.summary', {
              count: number(dictionary.fields),
              withData: number(dictionary.withData),
            })
          }}
          <SmartLink
            :href="`${base}/schema`"
            :class="['font-bold underline underline-offset-2', focusRing]"
          >
            {{ t('discovery.distribution.dictionary.open') }}
          </SmartLink>
        </p>
      </section>
    </div>

    <aside class="flex min-w-0 flex-col gap-5">
      <AboutPanel
        :distribution="distribution"
        :dataset="dataset"
        :schema="schema"
      />
      <CoveragePanel
        v-if="bbox"
        :bbox="bbox"
        :map-href="distribution.enhancement.preview ? `${base}/map` : undefined"
      />
      <RecentChanges :id="distribution.id" type="distribution" />
      <OtherDistributions v-if="others.length" :distributions="others" />
    </aside>
  </div>
</template>
