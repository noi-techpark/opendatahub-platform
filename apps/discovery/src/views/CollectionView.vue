<script setup lang="ts">
import { Key } from '@lucide/vue'
import {
  Breadcrumb,
  Button,
  CollectionHeader,
  EmptyState,
  FactList,
  MetadataBlock,
  Panel,
  SmartLink,
  Tag,
  container,
  focusRing,
  type FactItem,
  type MetadataSection,
  type TabNavItem,
} from 'opendatahub-vue-design'
import {
  accessPlanOf,
  accessRequestPath,
  closedDatasets,
  httpUrl,
  humanize,
  isNotFound,
  labelIn,
  langOf,
  liveCandidates,
  localized,
  providerName,
  sortDatasets,
  toolsFor,
  validBbox,
} from '@opendatahub/catalog-ui'
import { useCollection, useTools } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import DatasetExplorer from '../components/collection/DatasetExplorer.vue'
import CoveragePanel from '../components/extent/CoveragePanel.vue'
import RecentChanges from '../components/changelog/RecentChanges.vue'
import UpcomingBreaking from '../components/changelog/UpcomingBreaking.vue'
import AccessTag from '../components/AccessTag.vue'
import ProviderNames from '../components/provider/ProviderNames.vue'
import { lifecycleTones } from '../components/presentation.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useLabels } from '../composables/use-labels.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang, date, coverage } = useContentLanguage()
const labels = useLabels()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const collection = useCollection(id)
const tools = useTools()

const CollectionMap = defineAsyncComponent(
  () => import('../components/collection/CollectionMap.vue'),
)

const item = computed(() => collection.data.value)
const missing = computed(() => isNotFound(collection.error.value))
const text = computed(() =>
  item.value ? localized(item.value.detail, lang.value) : undefined,
)
usePageTitle(() => text.value?.title)

const access = computed(() => item.value?.access)
const accessText = computed(() =>
  access.value ? labels.access(access.value) : '',
)
// A request is made for the collection only when every dataset asks for one; for a part, per dataset.
const accessRequest = computed(() =>
  access.value === 'closed'
    ? accessPlanOf(closedDatasets(item.value?.datasets ?? [])).targets.length >
      0
    : false,
)

const datasets = computed(() =>
  sortDatasets(item.value?.datasets ?? [], lang.value),
)

const categories = computed(() =>
  (item.value?.categories ?? []).map(labels.category),
)
const keywords = computed(() => (item.value?.tags ?? []).map(humanize))
const bbox = computed(() =>
  validBbox(item.value?.bbox) ? item.value?.bbox : undefined,
)

// The supported lifecycle is the ordinary state and is never shown as a tag.
const hasLifecycleTag = computed(
  () =>
    item.value?.lifecycle === 'beta' || item.value?.lifecycle === 'deprecated',
)
const lifecycleLabel = computed(() => t('discovery.collection.facts.lifecycle'))

/** A fact the panel draws itself rather than as text. */
interface Fact extends FactItem {
  kind?: 'lifecycle' | 'access' | 'owners'
}
// The value slot hands back the very object of `facts`, so its kind is there.
const kindOf = (fact: FactItem) => (fact as Fact).kind

const facts = computed<Fact[]>(() => {
  if (!item.value) return []
  const timeCoverage = coverage(item.value.temporal)
  return [
    ...(timeCoverage
      ? [
          {
            label: t('discovery.collection.facts.coverage'),
            value: timeCoverage,
          },
        ]
      : []),
    ...(hasLifecycleTag.value
      ? [{ label: lifecycleLabel.value, value: '', kind: 'lifecycle' as const }]
      : []),
    ...(access.value
      ? [
          {
            label: t('discovery.collection.facts.availability'),
            value: accessText.value,
            strong: true,
            kind: 'access' as const,
          },
        ]
      : []),
    {
      label: t('discovery.collection.facts.licenses'),
      value:
        item.value.licenses.join(', ') || t('discovery.collection.facts.none'),
    },
    {
      label: t('discovery.collection.facts.category'),
      value: categories.value.join(' · '),
    },
    {
      label: t('discovery.collection.facts.owners'),
      value:
        item.value.owners.map(providerName).join(', ') ||
        t('discovery.collection.facts.unknown'),
      ...(item.value.owners.length ? { kind: 'owners' as const } : {}),
    },
    {
      label: t('discovery.collection.facts.keywords'),
      value: keywords.value.join(', '),
    },
    {
      label: t('discovery.collection.facts.modified'),
      value:
        date(item.value.modified) || t('discovery.collection.facts.unknown'),
    },
  ]
})

const toolLinks = computed(() =>
  datasets.value.flatMap((dataset) =>
    toolsFor(tools.data.value ?? [], dataset).map((entry) => ({
      key: `${dataset.id}/${entry.tool.id}`,
      dataset: labelIn(dataset.title, lang.value) ?? dataset.id,
      tool: localized(entry.tool.detail, lang.value).title,
      href: entry.href,
    })),
  ),
)

const sections = computed<MetadataSection[]>(() => [
  {
    id: 'keywords',
    title: t('discovery.collection.sections.keywords'),
    count: keywords.value.length,
  },
  {
    id: 'categories',
    title: t('discovery.collection.sections.categories'),
    preview: categories.value.join(' · '),
  },
  {
    id: 'services',
    title: t('discovery.collection.sections.services'),
    count: item.value?.dataServices.length ?? 0,
  },
  ...(toolLinks.value.length
    ? [
        {
          id: 'tools',
          title: t('discovery.collection.sections.tools'),
          count: toolLinks.value.length,
        },
      ]
    : []),
])

const base = computed(() => `/collections/${encodeURIComponent(id.value)}`)
// Tiles of its own, or a vehicle feed the map reads and draws live.
const hasMap = computed(
  () =>
    Boolean(item.value?.preview) ||
    liveCandidates(item.value?.datasets ?? []).length > 0,
)
const active = computed(() =>
  route.meta.tab === 'map' && hasMap.value ? 'map' : 'overview',
)
// The map tab of a collection without tiles sends the person to its overview.
watch(
  [item, () => route.meta.tab],
  () => {
    if (item.value && route.meta.tab === 'map' && !hasMap.value) {
      void router.replace({ path: base.value })
    }
  },
  { immediate: true },
)
const tabs = computed<TabNavItem[]>(() =>
  (['overview', 'map'] as const).map((name) => ({
    label: t(`discovery.collection.tabs.${name}`),
    href: name === 'overview' ? base.value : `${base.value}/map`,
    current: name === active.value,
    tour: `collection-tab-${name}`,
  })),
)

const linkClass = ['font-bold underline underline-offset-2', focusRing]
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.collection.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.collection.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="collection.isPending.value"
      :error="collection.error.value"
      @retry="collection.refetch()"
    />
    <template v-else-if="text">
      <CollectionHeader
        :title="text.title"
        :description="text.description"
        :tabs="hasMap ? tabs : []"
        :tabs-label="t('discovery.collection.tabsLabel')"
      >
        <template #breadcrumb>
          <Breadcrumb
            size="sm"
            :label="t('discovery.collection.breadcrumb')"
            :items="[
              { label: t('shell.nav.datasets'), href: '/' },
              { label: text.title },
            ]"
          />
        </template>
        <template v-if="access === 'closed' || hasLifecycleTag" #badges>
          <AccessTag v-if="access === 'closed'" :access="access" />
          <Tag
            v-if="item.lifecycle && hasLifecycleTag"
            :tone="lifecycleTones[item.lifecycle]"
          >
            {{ labels.lifecycle(item.lifecycle) }}
          </Tag>
        </template>
        <p v-if="text.lang !== lang" class="text-body-sm">
          {{ t('discovery.collection.languageNote') }}
        </p>
        <template v-if="accessRequest" #actions>
          <Button
            variant="primary"
            :href="accessRequestPath('collection', item.id)"
          >
            <template #leading
              ><Key class="size-4" aria-hidden="true"
            /></template>
            {{ t('discovery.access.request') }}
          </Button>
        </template>
      </CollectionHeader>

      <UpcomingBreaking :collection-id="item.id" class="mt-6" />

      <div
        v-if="active === 'map'"
        data-tour="collection-map"
        class="py-6 sm:py-8"
      >
        <CollectionMap :key="item.id" :collection="item" :title="text.title" />
      </div>

      <div
        v-else
        class="grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10"
      >
        <div class="min-w-0">
          <section id="datasets" class="scroll-mt-6">
            <div
              class="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
            >
              <h2 class="text-title-md sm:text-title">
                {{ t('discovery.collection.datasets') }}
                <span class="text-heading text-ink-muted font-normal">
                  {{ item.datasets.length }}
                </span>
              </h2>
            </div>
            <p v-if="!item.datasets.length" class="text-body text-ink-muted">
              {{ t('discovery.collection.noDatasets') }}
            </p>
            <DatasetExplorer
              v-else
              :datasets="item.datasets"
              :access="access"
            />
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
                  {{ t('discovery.collection.noServices') }}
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
                      {{ t('discovery.collection.documentation') }}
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
                    <span class="text-ink-muted"> · {{ link.dataset }}</span>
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
                  v-if="kindOf(fact) === 'lifecycle' && item.lifecycle"
                  :tone="lifecycleTones[item.lifecycle]"
                >
                  {{ labels.lifecycle(item.lifecycle) }}
                </Tag>
                <AccessTag
                  v-else-if="kindOf(fact) === 'access' && access"
                  :access="access"
                  show-open
                />
                <ProviderNames
                  v-else-if="kindOf(fact) === 'owners'"
                  :providers="item.owners"
                />
                <span v-else>{{ fact.value }}</span>
              </template>
            </FactList>
          </Panel>
          <CoveragePanel
            v-if="bbox"
            :bbox="bbox"
            :map-href="hasMap ? `${base}/map` : undefined"
          />
          <RecentChanges :id="item.id" type="collection" />
        </aside>
      </div>
    </template>
  </div>
</template>
