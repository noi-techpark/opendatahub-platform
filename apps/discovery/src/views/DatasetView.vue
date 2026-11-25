<script setup lang="ts">
import { ArrowDown, Key, Navigation } from '@lucide/vue'
import {
  Banner,
  Breadcrumb,
  Button,
  ChoiceChipGroup,
  DatasetHeader,
  EmptyState,
  FactList,
  MetadataBlock,
  Panel,
  SmartLink,
  Tag,
  TabNav,
  container,
  focusRing,
  type FactItem,
  type MetadataSection,
  type TabNavItem,
} from '@odh/design-system'
import { natureValues } from '@opendatahub/api'
import {
  accessOf,
  accessRequestFor,
  httpUrl,
  humanize,
  isNotFound,
  labelIn,
  langOf,
  localized,
  sortDistributions,
  toolsFor,
  validBbox,
} from '@opendatahub/catalog-ui'
import { useDataset, useTools } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { pinLink } from '@opendatahub/pin'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import DistributionsTable from '../components/dataset/DistributionsTable.vue'
import CoveragePanel from '../components/extent/CoveragePanel.vue'
import { lifecycleTones } from '../components/presentation.ts'
import { useAppConfig } from '../composables/use-app-config.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useLabels } from '../composables/use-labels.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang, date, coverage } = useContentLanguage()
const labels = useLabels()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const dataset = useDataset(id)
const tools = useTools()
const config = useAppConfig()

const DatasetMap = defineAsyncComponent(
  () => import('../components/dataset/DatasetMap.vue'),
)

const item = computed(() => dataset.data.value)
const missing = computed(() => isNotFound(dataset.error.value))
const text = computed(() =>
  item.value ? localized(item.value.detail, lang.value) : undefined,
)
usePageTitle(() => text.value?.title)

// A dataset with a map preview can be pinned to the person's console dashboard as a map showing it.
const pinMapHref = computed(() => {
  if (!item.value?.preview || !text.value) return undefined
  return pinLink(config.appUrls.console, 'catalog', 'map', {
    title: text.value.title.slice(0, 80),
    layers: [item.value.id],
  })
})

const access = computed(() => accessOf(item.value?.distributions ?? []))
const accessText = computed(() => {
  if (access.value === 'open') return t('discovery.access.open')
  if (access.value === 'closed') return t('discovery.access.closed')
  return t('discovery.access.partly')
})
const accessRequest = computed(() => {
  const closed = item.value?.distributions.find(
    (distribution) =>
      distribution.closed &&
      accessRequestFor({
        closed: true,
        accessRequest: distribution.accessRequest,
      }),
  )
  return closed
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
const typeOptions = computed(() => [
  { value: 'all', label: t('discovery.dataset.allTypes') },
  ...natureValues.map((nature) => ({
    value: nature,
    label: labels.nature(nature),
  })),
])
const shown = computed(() =>
  distributions.value.filter(
    (d) => type.value === 'all' || d.nature === type.value,
  ),
)
const formats = computed(() => [
  ...new Set(distributions.value.map((d) => labels.standard(d.standard.name))),
])

const categories = computed(() =>
  (item.value?.categories ?? []).map(labels.category),
)
const firstCategory = computed(() => item.value?.categories[0])
const keywords = computed(() => (item.value?.tags ?? []).map(humanize))
const bbox = computed(() =>
  validBbox(item.value?.bbox) ? item.value?.bbox : undefined,
)

const lifecycleLabel = computed(() => t('discovery.dataset.facts.lifecycle'))

const facts = computed<FactItem[]>(() => {
  if (!item.value) return []
  const timeCoverage = coverage(item.value.temporal)
  return [
    ...(timeCoverage
      ? [{ label: t('discovery.dataset.facts.coverage'), value: timeCoverage }]
      : []),
    ...(item.value.lifecycle
      ? [{ label: lifecycleLabel.value, value: '' }]
      : []),
    {
      label: t('discovery.dataset.facts.availability'),
      value: accessText.value,
      strong: true,
    },
    {
      label: t('discovery.dataset.facts.licenses'),
      value:
        item.value.licenses.join(', ') || t('discovery.dataset.facts.none'),
    },
    {
      label: t('discovery.dataset.facts.category'),
      value: categories.value.join(' · '),
    },
    {
      label: t('discovery.dataset.facts.owners'),
      value:
        item.value.owners.join(', ') || t('discovery.dataset.facts.unknown'),
    },
    {
      label: t('discovery.dataset.facts.keywords'),
      value: keywords.value.join(', '),
    },
    {
      label: t('discovery.dataset.facts.modified'),
      value: date(item.value.modified) || t('discovery.dataset.facts.unknown'),
    },
  ]
})

const toolLinks = computed(() =>
  distributions.value.flatMap((distribution) =>
    toolsFor(tools.data.value ?? [], distribution).map((entry) => ({
      key: `${distribution.id}/${entry.tool.id}`,
      distribution: labelIn(distribution.title, lang.value) ?? distribution.id,
      tool: localized(entry.tool.detail, lang.value).title,
      href: entry.href,
    })),
  ),
)

const sections = computed<MetadataSection[]>(() => [
  {
    id: 'keywords',
    title: t('discovery.dataset.sections.keywords'),
    count: keywords.value.length,
  },
  {
    id: 'categories',
    title: t('discovery.dataset.sections.categories'),
    preview: categories.value.join(' · '),
  },
  {
    id: 'services',
    title: t('discovery.dataset.sections.services'),
    count: item.value?.dataServices.length ?? 0,
  },
  ...(toolLinks.value.length
    ? [
        {
          id: 'tools',
          title: t('discovery.dataset.sections.tools'),
          count: toolLinks.value.length,
        },
      ]
    : []),
])

const base = computed(() => `/datasets/${encodeURIComponent(id.value)}`)
const hasMap = computed(() => Boolean(item.value?.preview))
const active = computed(() =>
  route.meta.tab === 'map' && hasMap.value ? 'map' : 'overview',
)
// The map tab of a dataset without tiles sends the person to its overview.
watch([item, () => route.meta.tab], () => {
  if (item.value && route.meta.tab === 'map' && !hasMap.value) {
    void router.replace({ path: base.value })
  }
})
const tabs = computed<TabNavItem[]>(() =>
  (['overview', 'map'] as const).map((name) => ({
    label: t(`discovery.dataset.tabs.${name}`),
    href: name === 'overview' ? base.value : `${base.value}/map`,
    current: name === active.value,
  })),
)

const linkClass = ['font-bold underline underline-offset-2', focusRing]

function scrollToTable() {
  document
    .getElementById('distributions')
    ?.scrollIntoView({ behavior: 'smooth' })
}
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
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
      <Banner v-if="accessRequest" class="mb-6">
        {{ t('discovery.dataset.banner', { target: accessRequest.target }) }}
      </Banner>

      <DatasetHeader
        :title="text.title"
        :description="text.description"
        :class="hasMap ? '!border-b-0 !pb-0' : ''"
      >
        <template #breadcrumb>
          <Breadcrumb
            size="sm"
            :label="t('discovery.dataset.breadcrumb')"
            :items="[
              { label: t('shell.nav.datasets'), href: '/datasets' },
              ...(firstCategory
                ? [
                    {
                      label: labels.category(firstCategory),
                      href: `/datasets?category=${firstCategory}`,
                    },
                  ]
                : []),
              { label: text.title },
            ]"
          />
        </template>
        <template #badges>
          <Tag v-if="access" :tone="access === 'open' ? 'success' : 'warning'">
            {{ accessText }}
          </Tag>
          <Tag v-if="item.lifecycle" :tone="lifecycleTones[item.lifecycle]">
            {{ labels.lifecycle(item.lifecycle) }}
          </Tag>
          <Tag
            v-if="item.standards.includes('opendatahub-timeseries')"
            tone="plain"
            class="!text-ink"
          >
            {{ t('discovery.timeSeries') }}
          </Tag>
          <span
            v-if="categories.length"
            class="text-eyebrow text-ink-muted inline-flex items-center gap-1.5 font-bold uppercase tracking-widest"
          >
            <Navigation class="size-4" aria-hidden="true" />
            {{ categories.join(' · ') }}
          </span>
        </template>
        <p v-if="item.modified">
          {{ t('discovery.dataset.updated', { date: date(item.modified) }) }}
        </p>
        <p v-if="text.lang !== lang" class="text-body-sm">
          {{ t('discovery.dataset.languageNote') }}
        </p>
        <p class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span
            class="text-eyebrow text-ink-muted font-bold uppercase tracking-widest"
          >
            {{ t('discovery.dataset.distributionsLine') }}
          </span>
          <span class="text-ink font-bold">
            {{ item.distributions.length
            }}<template v-if="formats.length">
              · {{ formats.join(', ') }}</template
            >
          </span>
          <button
            type="button"
            :class="[
              'text-ink inline-flex items-center gap-1 font-bold underline underline-offset-2',
              focusRing,
            ]"
            @click="scrollToTable"
          >
            {{ t('discovery.dataset.seeTable') }}
            <ArrowDown class="size-3.5" aria-hidden="true" />
          </button>
        </p>
        <template v-if="accessRequest" #actions>
          <Button variant="primary" :href="accessRequest.href">
            <template #leading
              ><Key class="size-4" aria-hidden="true"
            /></template>
            {{ t('discovery.dataset.requestAccess') }}
          </Button>
        </template>
      </DatasetHeader>

      <TabNav
        v-if="hasMap"
        class="mt-6"
        :items="tabs"
        :label="t('discovery.dataset.tabsLabel')"
      />

      <div v-if="active === 'map'" class="py-6 sm:py-8">
        <DatasetMap :dataset="item" :title="text.title" />
      </div>

      <div
        v-else
        class="grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10"
      >
        <div class="min-w-0">
          <section id="distributions" class="scroll-mt-6">
            <div
              class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
            >
              <h2 class="text-title-md sm:text-title">
                {{ t('discovery.dataset.distributions') }}
                <span class="text-heading text-ink-muted font-normal">
                  {{ item.distributions.length }}
                </span>
              </h2>
              <a
                v-if="accessRequest && access === 'closed'"
                :href="accessRequest.href"
                :class="['text-body underline', focusRing]"
              >
                {{ t('discovery.dataset.requestAccess') }}
              </a>
              <ChoiceChipGroup
                v-else-if="distributions.length > 2"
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
            <DistributionsTable v-else :distributions="shown" />
          </section>

          <div class="mt-8">
            <MetadataBlock :sections="sections">
              <template #keywords>
                <ul class="flex flex-wrap gap-2">
                  <li v-for="keyword in keywords" :key="keyword">
                    <Tag tone="muted">{{ keyword }}</Tag>
                  </li>
                </ul>
              </template>
              <template #categories>
                <p>{{ categories.join(' · ') }}</p>
              </template>
              <template #services>
                <p v-if="!item.dataServices.length" class="text-ink-muted">
                  {{ t('discovery.dataset.noServices') }}
                </p>
                <ul v-else class="flex flex-col gap-3">
                  <li
                    v-for="service in item.dataServices"
                    :key="service.id"
                    class="flex flex-col gap-1"
                  >
                    <span class="font-bold" :lang="langOf(service.title, lang)">
                      {{ labelIn(service.title, lang) }}
                    </span>
                    <SmartLink
                      v-if="httpUrl(service.endpointURL)"
                      :href="httpUrl(service.endpointURL)!"
                      :class="[
                        'text-body-sm break-all font-mono underline',
                        focusRing,
                      ]"
                    >
                      {{ service.endpointURL }}
                    </SmartLink>
                    <SmartLink
                      v-if="httpUrl(service.endpointDescription)"
                      :href="httpUrl(service.endpointDescription)!"
                      :class="linkClass"
                    >
                      {{ t('discovery.dataset.documentation') }}
                    </SmartLink>
                  </li>
                </ul>
              </template>
              <template #tools>
                <ul class="flex flex-col gap-1.5">
                  <li v-for="link in toolLinks" :key="link.key">
                    <SmartLink :href="link.href" :class="linkClass">{{
                      link.tool
                    }}</SmartLink>
                    <span class="text-ink-muted">
                      · {{ link.distribution }}</span
                    >
                  </li>
                </ul>
              </template>
            </MetadataBlock>
          </div>
        </div>

        <aside class="flex min-w-0 flex-col gap-5">
          <Panel>
            <FactList :items="facts">
              <template #value="{ item: fact }">
                <Tag
                  v-if="
                    fact.label === t('discovery.dataset.facts.lifecycle') &&
                    item.lifecycle
                  "
                  :tone="lifecycleTones[item.lifecycle]"
                >
                  {{ labels.lifecycle(item.lifecycle) }}
                </Tag>
                <span v-else>{{ fact.value }}</span>
              </template>
            </FactList>
          </Panel>
          <CoveragePanel
            v-if="bbox"
            :bbox="bbox"
            :map-href="hasMap ? `${base}/map` : undefined"
            :pin-href="pinMapHref"
          />
        </aside>
      </div>
    </template>
  </div>
</template>
