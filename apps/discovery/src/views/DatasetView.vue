<script setup lang="ts">
import { Key } from '@lucide/vue'
import {
  Breadcrumb,
  Button,
  DatasetHeader,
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
  closedDistributions,
  httpUrl,
  humanize,
  isNotFound,
  labelIn,
  langOf,
  liveCandidates,
  localized,
  providerName,
  sortDistributions,
  toolsFor,
  validBbox,
} from '@opendatahub/catalog-ui'
import { useDataset, useTools } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import DistributionExplorer from '../components/dataset/DistributionExplorer.vue'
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
const dataset = useDataset(id)
const tools = useTools()

const DatasetMap = defineAsyncComponent(
  () => import('../components/dataset/DatasetMap.vue'),
)

const item = computed(() => dataset.data.value)
const missing = computed(() => isNotFound(dataset.error.value))
const text = computed(() =>
  item.value ? localized(item.value.detail, lang.value) : undefined,
)
usePageTitle(() => text.value?.title)

const access = computed(() => item.value?.access)
const accessText = computed(() =>
  access.value ? labels.access(access.value) : '',
)
// A request is made for the dataset only when every distribution asks for one; for a part, per distribution.
const accessRequest = computed(() =>
  access.value === 'closed'
    ? accessPlanOf(closedDistributions(item.value?.distributions ?? [])).targets
        .length > 0
    : false,
)

const distributions = computed(() =>
  sortDistributions(item.value?.distributions ?? [], lang.value),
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
const lifecycleLabel = computed(() => t('discovery.dataset.facts.lifecycle'))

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
      ? [{ label: t('discovery.dataset.facts.coverage'), value: timeCoverage }]
      : []),
    ...(hasLifecycleTag.value
      ? [{ label: lifecycleLabel.value, value: '', kind: 'lifecycle' as const }]
      : []),
    ...(access.value
      ? [
          {
            label: t('discovery.dataset.facts.availability'),
            value: accessText.value,
            strong: true,
            kind: 'access' as const,
          },
        ]
      : []),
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
        item.value.owners.map(providerName).join(', ') ||
        t('discovery.dataset.facts.unknown'),
      ...(item.value.owners.length ? { kind: 'owners' as const } : {}),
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
// Tiles of its own, or a vehicle feed the map reads and draws live.
const hasMap = computed(
  () =>
    Boolean(item.value?.preview) ||
    liveCandidates(item.value?.distributions ?? []).length > 0,
)
const active = computed(() =>
  route.meta.tab === 'map' && hasMap.value ? 'map' : 'overview',
)
// The map tab of a dataset without tiles sends the person to its overview.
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
    label: t(`discovery.dataset.tabs.${name}`),
    href: name === 'overview' ? base.value : `${base.value}/map`,
    current: name === active.value,
  })),
)

const linkClass = ['font-bold underline underline-offset-2', focusRing]
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.dataset.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.dataset.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="dataset.isPending.value"
      :error="dataset.error.value"
      @retry="dataset.refetch()"
    />
    <template v-else-if="text">
      <DatasetHeader
        :title="text.title"
        :description="text.description"
        :tabs="hasMap ? tabs : []"
        :tabs-label="t('discovery.dataset.tabsLabel')"
      >
        <template #breadcrumb>
          <Breadcrumb
            size="sm"
            :label="t('discovery.dataset.breadcrumb')"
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
          {{ t('discovery.dataset.languageNote') }}
        </p>
        <template v-if="accessRequest" #actions>
          <Button
            variant="primary"
            :href="accessRequestPath('dataset', item.id)"
          >
            <template #leading
              ><Key class="size-4" aria-hidden="true"
            /></template>
            {{ t('discovery.access.request') }}
          </Button>
        </template>
      </DatasetHeader>

      <UpcomingBreaking :dataset-id="item.id" class="mt-6" />

      <div v-if="active === 'map'" class="py-6 sm:py-8">
        <DatasetMap :key="item.id" :dataset="item" :title="text.title" />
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
            </div>
            <p
              v-if="!item.distributions.length"
              class="text-body text-ink-muted"
            >
              {{ t('discovery.dataset.noDistributions') }}
            </p>
            <DistributionExplorer
              v-else
              :distributions="item.distributions"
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
          <RecentChanges :id="item.id" type="dataset" />
        </aside>
      </div>
    </template>
  </div>
</template>
