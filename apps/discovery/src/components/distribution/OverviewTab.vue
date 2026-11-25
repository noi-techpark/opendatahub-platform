<script setup lang="ts">
import {
  DataTable,
  FactList,
  InlineNotice,
  MetadataBlock,
  Panel,
  SmartLink,
  StatGrid,
  Tag,
  focusRing,
  type DataTableColumn,
  type FactItem,
  type MetadataSection,
} from '@odh/design-system'
import {
  formatFactValue,
  httpUrl,
  humanize,
  labelIn,
  langOf,
  liveFeed,
  localized,
  providerLicenses,
  schemaRows,
  summarize,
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
import { lifecycleTones } from '../presentation.ts'
import PartsTable from './PartsTable.vue'
import CoveragePanel from '../extent/CoveragePanel.vue'
import ProviderList from './ProviderList.vue'
import ReachabilityLine from './ReachabilityLine.vue'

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

// The data dictionary shows the first fields; the schema tab has them all.
const dictionaryRows = 6

const { t } = useMessages()
const { lang, date, coverage, number } = useContentLanguage()
const labels = useLabels()

const enhancement = computed(() => props.distribution.enhancement)
const isArchive = computed(() => props.distribution.nature === 'archive')
const notLive = computed(
  () =>
    props.distribution.nature === 'realtime' && !liveFeed(props.distribution),
)
const base = computed(
  () => `/distributions/${encodeURIComponent(props.distribution.id)}`,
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

const stats = computed(() => [
  {
    value:
      enhancement.value.recordCount === undefined
        ? '—'
        : number(enhancement.value.recordCount),
    label: t('discovery.distribution.facts.records'),
  },
  ...(props.schema
    ? [
        {
          value: number(schemaRows(props.schema.fields).length),
          label: t('discovery.distribution.facts.fields'),
        },
      ]
    : []),
])

const closed = computed(() =>
  props.distribution.providers.some((p) => p.closed),
)
const producers = computed(() =>
  summarize(
    props.distribution.providers.map((provider) => provider.name),
    1,
  ),
)

const lifecycleLabel = computed(() =>
  t('discovery.distribution.facts.lifecycle'),
)
const bbox = computed(() =>
  validBbox(enhancement.value.bbox) ? enhancement.value.bbox : undefined,
)

const details = computed<FactItem[]>(() => {
  const timeCoverage = coverage(enhancement.value.temporal)
  const licenses = providerLicenses(props.distribution.providers)
  const count = props.distribution.providers.length
  return [
    ...(timeCoverage
      ? [
          {
            label: t('discovery.distribution.facts.coverage'),
            value: timeCoverage,
          },
        ]
      : []),
    { label: lifecycleLabel.value, value: '' },
    {
      label: t('discovery.distribution.facts.availability'),
      value: closed.value
        ? t('discovery.access.closed')
        : t('discovery.access.open'),
      strong: true,
    },
    ...(licenses.length
      ? [
          {
            label: t('discovery.distribution.facts.license'),
            value: licenses.join(', '),
          },
        ]
      : []),
    {
      label: t('discovery.distribution.facts.format'),
      value: `${labels.standard(props.distribution.standard.name)} · ${props.distribution.mediaType}`,
    },
    {
      label: t('discovery.distribution.facts.producer'),
      value:
        count > 1
          ? t('discovery.distribution.facts.producerMore', {
              count,
              name: producers.value.shown[0] ?? '',
            })
          : (producers.value.shown[0] ?? ''),
    },
    {
      label: t('discovery.distribution.facts.modified'),
      value:
        date(enhancement.value.modified) ||
        t('discovery.distribution.facts.unknown'),
    },
    { label: t('discovery.distribution.facts.dataset'), value: '' },
  ]
})

const datasetTitle = computed(() =>
  props.dataset
    ? localized(props.dataset.detail, lang.value).title
    : props.distribution.datasetId,
)
const datasetHref = computed(
  () => `/datasets/${encodeURIComponent(props.distribution.datasetId)}`,
)
const datasetLabel = computed(() => t('discovery.distribution.facts.dataset'))

const facts = computed<FactItem[]>(() =>
  enhancement.value.facts.map((fact) => ({
    label: labelIn(fact.label, lang.value) ?? fact.key,
    value: formatFactValue(fact.value, fact.unit, lang.value),
  })),
)

const dictionaryColumns = computed<DataTableColumn[]>(() => [
  {
    key: 'id',
    label: t('discovery.distribution.dictionary.field'),
    class: 'w-[28%]',
    mobile: 'title',
  },
  {
    key: 'type',
    label: t('discovery.distribution.dictionary.type'),
    class: 'w-[20%]',
    mobile: 'meta',
  },
  {
    key: 'description',
    label: t('discovery.distribution.dictionary.description'),
    mobile: 'field',
  },
])
const dictionary = computed(() =>
  props.schema
    ? schemaRows(props.schema.fields)
        .filter((row) => !row.parent)
        .slice(0, dictionaryRows)
        .map((row) => ({ ...row, description: row.description ?? '' }))
    : [],
)

const others = computed(() =>
  props.siblings.filter((sibling) => sibling.id !== props.distribution.id),
)
const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
    <div class="min-w-0">
      <h2 class="text-kpi">{{ t('discovery.distribution.aboutTitle') }}</h2>
      <div class="mt-3">
        <ReachabilityLine
          :health="distribution.health"
          :probe="distribution.latestProbe"
          :unreachable-since="distribution.unreachableSince"
        />
      </div>
      <InlineNotice v-if="notLive" class="mt-4">
        {{
          t('discovery.distribution.realtimeNote', {
            mediaType: distribution.mediaType,
          })
        }}
      </InlineNotice>

      <div class="mt-7">
        <MetadataBlock :sections="sections" :default-open="['endpoints']">
          <template #endpoints>
            <FactList variant="wide" :items="endpoint">
              <template #value="{ item }">
                <a
                  v-if="item.value === distribution.accessURL && accessURL"
                  :href="accessURL"
                  :class="[
                    'text-body-sm break-all font-mono underline underline-offset-2',
                    focusRing,
                  ]"
                >
                  {{ item.value }}
                </a>
                <SmartLink
                  v-else-if="item.value === documentation && documentation"
                  :href="documentation"
                  :class="[
                    'text-accent break-all underline underline-offset-2',
                    focusRing,
                  ]"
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
            <ProviderList :providers="distribution.providers" />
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
        v-if="dictionary.length"
        class="mt-10"
        aria-labelledby="dictionary"
      >
        <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="dictionary" class="text-kpi">
            {{ t('discovery.distribution.dictionary.title') }}
          </h2>
          <SmartLink :href="`${base}/schema`" :class="['text-body', focusRing]">
            {{ t('discovery.distribution.dictionary.open') }}
          </SmartLink>
        </div>
        <DataTable
          :caption="t('discovery.distribution.dictionary.title')"
          row-key="id"
          :columns="dictionaryColumns"
          :rows="dictionary"
        >
          <template #cell-id="{ value }">
            <span class="text-body-sm break-all font-mono">{{ value }}</span>
          </template>
          <template #cell-type="{ value }">
            <span class="text-ink-muted">{{ value }}</span>
          </template>
        </DataTable>
      </section>

      <section v-if="facts.length" class="mt-10" aria-labelledby="facts">
        <h2 id="facts" class="text-kpi mb-3">
          {{ t('discovery.distribution.facts.title') }}
        </h2>
        <FactList variant="wide" :items="facts" />
      </section>
    </div>

    <aside class="flex min-w-0 flex-col gap-5">
      <Panel :title="t('discovery.distribution.summary')">
        <StatGrid :items="stats" />
      </Panel>
      <Panel :title="t('discovery.distribution.aboutTitle')">
        <FactList :items="details">
          <template #value="{ item }">
            <Tag
              v-if="item.label === lifecycleLabel"
              :tone="lifecycleTones[distribution.lifecycle]"
            >
              {{ labels.lifecycle(distribution.lifecycle) }}
            </Tag>
            <SmartLink
              v-else-if="item.label === datasetLabel"
              :href="datasetHref"
              :class="['font-bold underline underline-offset-2', focusRing]"
            >
              {{ datasetTitle }}
            </SmartLink>
            <span v-else :class="item.mono ? 'text-body-sm font-mono' : ''">{{
              item.value
            }}</span>
          </template>
        </FactList>
      </Panel>
      <CoveragePanel
        v-if="bbox"
        :bbox="bbox"
        :map-href="distribution.enhancement.preview ? `${base}/map` : undefined"
      />
      <Panel v-if="others.length" :title="t('discovery.distribution.others')">
        <ul>
          <li
            v-for="other in others"
            :key="other.id"
            class="border-line border-t first:border-t-0 first:pt-0"
          >
            <SmartLink
              :href="href(other.id)"
              :class="[
                'hover:text-ink-muted flex items-baseline justify-between gap-4 py-3.5',
                focusRing,
              ]"
            >
              <span class="font-bold">{{ labelIn(other.title, lang) }}</span>
              <span class="text-ink-muted shrink-0">{{
                labels.standard(other.standard.name)
              }}</span>
            </SmartLink>
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</template>
