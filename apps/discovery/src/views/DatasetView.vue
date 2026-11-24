<script setup lang="ts">
import {
  Breadcrumb,
  Button,
  ChoiceChipGroup,
  DatasetHeader,
  EmptyState,
  FactList,
  Panel,
  StatGrid,
  Tag,
  container,
  type FactItem,
} from '@odh/design-system'
import {
  accessOf,
  accessRequestFor,
  hasTimeSeries,
  humanize,
  isNotFound,
  localized,
  sortDistributions,
  validBbox,
} from '@opendatahub/catalog-ui'
import { useDataset, useTools } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import DataServices from '../components/dataset/DataServices.vue'
import DistributionsTable from '../components/dataset/DistributionsTable.vue'
import { lifecycleTones } from '../components/presentation.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useLabels } from '../composables/use-labels.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang, date, coverage } = useContentLanguage()
const labels = useLabels()
const route = useRoute()
const id = computed(() => String(route.params.id))
const dataset = useDataset(id)
const tools = useTools()

const item = computed(() => dataset.data.value)
const missing = computed(() => isNotFound(dataset.error.value))
const text = computed(() =>
  item.value ? localized(item.value.detail, lang.value) : undefined,
)
usePageTitle(() => text.value?.title)

const access = computed(() => accessOf(item.value?.distributions ?? []))
const accessRequest = computed(() => {
  const closed = item.value?.distributions.find(
    (distribution) => distribution.closed && distribution.accessRequest,
  )
  return closed?.accessRequest
    ? accessRequestFor({ closed: true, accessRequest: closed.accessRequest })
    : undefined
})

const distributions = computed(() =>
  sortDistributions(item.value?.distributions ?? [], lang.value),
)
const type = ref('all')
watch(id, () => {
  type.value = 'all'
})
const typeOptions = computed(() => {
  const natures = [...new Set(distributions.value.map((d) => d.nature))]
  return [
    { value: 'all', label: t('discovery.dataset.allTypes') },
    ...natures.map((nature) => ({
      value: nature,
      label: labels.nature(nature),
    })),
  ]
})
const shown = computed(() =>
  distributions.value.filter(
    (d) => type.value === 'all' || d.nature === type.value,
  ),
)

const bbox = computed(() =>
  validBbox(item.value?.bbox) ? item.value?.bbox : undefined,
)

const facts = computed<FactItem[]>(() => {
  if (!item.value) return []
  return [
    {
      label: t('discovery.dataset.facts.coverage'),
      value:
        coverage(item.value.temporal) || t('discovery.dataset.facts.unknown'),
    },
    {
      label: t('discovery.dataset.facts.licenses'),
      value:
        item.value.licenses.join(', ') || t('discovery.dataset.facts.none'),
    },
    {
      label: t('discovery.dataset.facts.owners'),
      value:
        item.value.owners.join(', ') || t('discovery.dataset.facts.unknown'),
    },
    {
      label: t('discovery.dataset.facts.modified'),
      value: date(item.value.modified) || t('discovery.dataset.facts.unknown'),
    },
  ]
})

const stats = computed(() => [
  {
    value: String(item.value?.distributions.length ?? 0),
    label: t('discovery.dataset.stats.distributions'),
  },
  {
    value: String(item.value?.dataServices.length ?? 0),
    label: t('discovery.dataset.stats.services'),
  },
])

const extent = computed(() => {
  const [west, south, east, north] = bbox.value ?? []
  return [
    { label: t('discovery.dataset.extent.west'), value: west },
    { label: t('discovery.dataset.extent.south'), value: south },
    { label: t('discovery.dataset.extent.east'), value: east },
    { label: t('discovery.dataset.extent.north'), value: north },
  ].map(({ label, value }) => ({
    label,
    value: `${value?.toFixed(4)}°`,
    mono: true,
  }))
})
</script>

<template>
  <main :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.dataset.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.dataset.notFoundBody') }}</p>
      <template #action>
        <Button href="/datasets">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="dataset.isPending.value"
      :error="dataset.error.value"
      @retry="dataset.refetch()"
    />
    <template v-else-if="text">
      <DatasetHeader :title="text.title" :description="text.description">
        <template #breadcrumb>
          <Breadcrumb
            size="sm"
            :label="t('discovery.dataset.breadcrumb')"
            :items="[
              { label: t('discovery.nav.datasets'), href: '/datasets' },
              { label: text.title },
            ]"
          />
        </template>
        <template #badges>
          <Tag :tone="access === 'open' ? 'success' : 'warning'">
            {{
              access === 'open'
                ? t('discovery.access.open')
                : access === 'closed'
                  ? t('discovery.access.closed')
                  : t('discovery.access.partly')
            }}
          </Tag>
          <Tag v-if="item.lifecycle" :tone="lifecycleTones[item.lifecycle]">
            {{ labels.lifecycle(item.lifecycle) }}
          </Tag>
          <Tag v-if="hasTimeSeries(item)" tone="outline">
            {{ t('discovery.timeSeries') }}
          </Tag>
          <Tag v-for="category in item.categories" :key="category" tone="plain">
            {{ labels.category(category) }}
          </Tag>
        </template>
        <p v-if="item.modified">
          {{ t('discovery.dataset.updated', { date: date(item.modified) }) }}
        </p>
        <p v-if="text.lang !== lang" class="text-body-sm">
          {{ t('discovery.dataset.languageNote') }}
        </p>
        <template v-if="accessRequest" #actions>
          <div class="flex flex-col items-start gap-2 lg:items-end">
            <Button variant="primary" :href="accessRequest.href">
              {{ t('discovery.dataset.requestAccess') }}
            </Button>
            <p class="text-caption text-ink-muted">
              {{ accessRequest.target }}
            </p>
          </div>
        </template>
      </DatasetHeader>

      <div class="grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div class="flex min-w-0 flex-col gap-10">
          <section id="distributions" aria-labelledby="distributions-heading">
            <div
              class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
            >
              <h2
                id="distributions-heading"
                class="text-title-md sm:text-title"
              >
                {{ t('discovery.dataset.distributions') }}
                <span class="text-heading text-ink-muted font-normal">
                  {{ item.distributions.length }}
                </span>
              </h2>
              <ChoiceChipGroup
                v-if="typeOptions.length > 2"
                v-model="type"
                :label="t('discovery.dataset.filterByType')"
                :options="typeOptions"
              />
            </div>
            <p
              v-if="!item.distributions.length"
              class="text-body text-ink-muted"
            >
              {{ t('discovery.dataset.noDistributions') }}
            </p>
            <DistributionsTable
              v-else
              :distributions="shown"
              :tools="tools.data.value ?? []"
            />
            <p v-if="accessRequest" class="text-body text-ink-muted mt-4">
              {{ t('discovery.dataset.requestNote') }}
            </p>
          </section>

          <DataServices :services="item.dataServices" />
        </div>

        <aside class="flex min-w-0 flex-col gap-5">
          <Panel :title="t('discovery.dataset.summary')">
            <StatGrid :items="stats" />
          </Panel>
          <Panel>
            <FactList :items="facts" />
          </Panel>
          <Panel :title="t('discovery.dataset.extent.title')">
            <FactList v-if="bbox" :items="extent" />
            <p v-else class="text-body text-ink-muted">
              {{ t('discovery.dataset.extent.none') }}
            </p>
          </Panel>
          <Panel
            v-if="item.tags.length"
            :title="t('discovery.dataset.keywords')"
          >
            <ul class="flex flex-wrap gap-2">
              <li v-for="tag in item.tags" :key="tag">
                <Tag tone="muted">{{ humanize(tag) }}</Tag>
              </li>
            </ul>
          </Panel>
        </aside>
      </div>
    </template>
  </main>
</template>
