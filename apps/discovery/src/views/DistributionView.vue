<script setup lang="ts">
import { Key, Lock } from '@lucide/vue'
import {
  Alert,
  Breadcrumb,
  Button,
  CopyButton,
  DistributionHeader,
  EmptyState,
  Tag,
  container,
  type SiblingDistribution,
  type TabNavItem,
} from 'opendatahub-vue-design'
import {
  accessPlanOf,
  accessRequestPath,
  httpUrl,
  contentSampleUrl,
  isNotFound,
  labelIn,
  liveFeed,
  liveKindOf,
  localized,
  providerLicenses,
  sortDistributions,
  summarize,
  summaryOf,
  toolsFor,
} from '@opendatahub/catalog-ui'
import {
  useDataService,
  useDataset,
  useDistribution,
  useParts,
  useSchema,
  useTools,
} from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import ContentSampleTab from '../components/distribution/ContentSampleTab.vue'
import GetDataTab from '../components/distribution/GetDataTab.vue'
import LiveTab from '../components/distribution/LiveTab.vue'
import OverviewTab from '../components/distribution/OverviewTab.vue'
import SchemaTab from '../components/distribution/SchemaTab.vue'
import { lifecycleTones } from '../components/presentation.ts'
import { useAppConfig } from '../composables/use-app-config.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useLabels } from '../composables/use-labels.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

type TabName = 'overview' | 'getData' | 'map' | 'schema' | 'sample'

const tabPaths: Record<TabName, string> = {
  overview: '',
  getData: '/get-data',
  map: '/map',
  schema: '/schema',
  sample: '/sample',
}

const DistributionMap = defineAsyncComponent(
  () => import('../components/distribution/DistributionMap.vue'),
)

const { t } = useMessages()
const config = useAppConfig()
const { lang, date } = useContentLanguage()
const labels = useLabels()
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const distribution = useDistribution(id)
const datasetId = computed(() => distribution.data.value?.datasetId ?? '')
const dataset = useDataset(
  datasetId,
  computed(() => datasetId.value !== ''),
)
const schema = useSchema(id)
const tools = useTools()
const item = computed(() => distribution.data.value)
const isArchive = computed(() => item.value?.nature === 'archive')
const parts = useParts(id, isArchive)

const missing = computed(() => isNotFound(distribution.error.value))
const text = computed(() =>
  item.value ? localized(item.value.detail, lang.value) : undefined,
)
usePageTitle(() => text.value?.title)

const live = computed(() => (item.value ? liveFeed(item.value) : undefined))
const contentSample = computed(() =>
  item.value ? contentSampleUrl(item.value) : undefined,
)
// Tiles, or a vehicle feed the map reads and draws live.
const hasMap = computed(
  () =>
    item.value !== undefined &&
    (Boolean(item.value.enhancement.preview) ||
      liveKindOf(item.value) !== undefined),
)
const requested = computed(() => (route.meta.tab as TabName) ?? 'overview')
// The schema is known to be missing when the API said 404. A failed request is not that: the
// schema tab then stays and says it could not load.
const noSchema = computed(
  () => schema.isSuccess.value && schema.data.value === null,
)
const available = computed<TabName[]>(() => [
  'overview',
  'getData',
  ...(hasMap.value ? (['map'] as const) : []),
  ...(schema.data.value || schema.isError.value ? (['schema'] as const) : []),
  ...(live.value || contentSample.value ? (['sample'] as const) : []),
])
const settled = computed(
  () => item.value !== undefined && !schema.isPending.value,
)
const active = computed<TabName>(() =>
  available.value.includes(requested.value) ? requested.value : 'overview',
)

const base = computed(() => `/distributions/${encodeURIComponent(id.value)}`)

// A tab that does not apply to this distribution sends the person to its overview.
watch([settled, requested, available, noSchema], () => {
  if (!settled.value || available.value.includes(requested.value)) return
  if (requested.value === 'schema' && !noSchema.value) return
  void router.replace({ path: base.value })
})

const tabs = computed<TabNavItem[]>(() =>
  available.value.map((name) => ({
    label: t(`discovery.distribution.tabs.${name}`),
    href: `${base.value}${tabPaths[name]}`,
    current: name === active.value,
  })),
)

const siblings = computed(() =>
  sortDistributions(dataset.data.value?.distributions ?? [], lang.value),
)
const siblingLinks = computed<SiblingDistribution[]>(() =>
  siblings.value.map((sibling) => ({
    label: labelIn(sibling.title, lang.value) ?? sibling.id,
    href: `/distributions/${encodeURIComponent(sibling.id)}`,
    aside: labels.nature(sibling.nature),
    current: sibling.id === id.value,
  })),
)
// The id is not a title and is spelled otherwise, so it is never shown in its place for the moment
// before the dataset arrives; a dataset that cannot be read is named by its id.
const datasetTitle = computed(() => {
  if (dataset.data.value) {
    return localized(dataset.data.value.detail, lang.value).title
  }
  return dataset.isPending.value ? t('common.loading') : datasetId.value
})
const datasetHref = computed(
  () => `/datasets/${encodeURIComponent(datasetId.value)}`,
)

// The data service comes from the dataset's embed; one the dataset does not list is read by its id. A
// distribution that names none needs no wait, and one that names a service never shows as having none.
const serviceId = computed(() => item.value?.accessService ?? '')
const embedded = computed(() =>
  dataset.data.value?.dataServices.find(
    (entry) => entry.id === serviceId.value,
  ),
)
const unlisted = computed(
  () => serviceId.value !== '' && dataset.isSuccess.value && !embedded.value,
)
const readService = useDataService(serviceId, unlisted)
const service = computed(() =>
  embedded.value
    ? embedded.value
    : readService.data.value
      ? summaryOf(readService.data.value)
      : undefined,
)
const serviceError = computed(() =>
  serviceId.value === '' || service.value
    ? null
    : (dataset.error.value ?? readService.error.value),
)
const serviceLoading = computed(
  () => serviceId.value !== '' && !service.value && !serviceError.value,
)
function retryService() {
  if (dataset.error.value) void dataset.refetch()
  else void readService.refetch()
}

// The supported lifecycle is the ordinary state; only the others are said.
const lifecycle = computed(() => item.value?.lifecycle ?? 'supported')
const closed = computed(
  () => item.value?.providers.some((provider) => provider.closed) ?? false,
)
const accessPlan = computed(() => accessPlanOf(item.value ? [item.value] : []))
const closedProviders = computed(() =>
  new Intl.ListFormat(lang.value, { type: 'conjunction' }).format(
    accessPlan.value.providers,
  ),
)
const providers = computed(() =>
  summarize(item.value?.providers.map((provider) => provider.name) ?? [], 3),
)
const licenses = computed(() => providerLicenses(item.value?.providers ?? []))
const toolLinks = computed(() =>
  item.value ? toolsFor(tools.data.value ?? [], item.value) : [],
)
const partItems = computed(
  () => parts.data.value?.pages.flatMap((page) => page.items) ?? [],
)
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.distribution.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.distribution.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="distribution.isPending.value"
      :error="distribution.error.value"
      @retry="distribution.refetch()"
    />
    <template v-else-if="text">
      <DistributionHeader
        :title="text.title"
        :description="text.description"
        :dataset-title="datasetTitle"
        :dataset-href="datasetHref"
        :siblings="siblingLinks.length > 1 ? siblingLinks : []"
        :siblings-label="
          t('discovery.distribution.siblings', { count: siblingLinks.length })
        "
        :tabs="tabs"
        :tabs-label="t('discovery.distribution.tabsLabel')"
      >
        <template #breadcrumb>
          <Breadcrumb
            size="sm"
            :label="t('discovery.distribution.breadcrumb')"
            :items="[
              { label: t('shell.nav.datasets'), href: '/' },
              { label: datasetTitle, href: datasetHref },
              { label: text.title },
            ]"
          />
        </template>
        <template #badges>
          <Tag tone="dark">{{ t('discovery.distribution.badge') }}</Tag>
          <Tag tone="muted">{{ labels.standard(item.standard.name) }}</Tag>
          <Tag tone="plain">{{ labels.nature(item.nature) }}</Tag>
          <Tag
            v-if="lifecycle !== 'supported'"
            :tone="lifecycleTones[lifecycle]"
          >
            {{ labels.lifecycle(lifecycle) }}
          </Tag>
          <Tag v-if="closed" tone="warning" class="gap-1">
            <Lock class="size-3 shrink-0" aria-hidden="true" />{{
              t('discovery.access.closed')
            }}
          </Tag>
        </template>
        <template #meta>
          <span v-if="item.enhancement.modified">
            {{
              t('discovery.distribution.updated', {
                date: date(item.enhancement.modified),
              })
            }}
          </span>
          <span v-if="providers.shown.length">
            · {{ providers.shown.join(', ')
            }}<template v-if="providers.more"> +{{ providers.more }}</template>
          </span>
          <span v-if="licenses.length"> · {{ licenses.join(', ') }}</span>
        </template>
        <template #actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="closed && accessPlan.targets.length"
              variant="primary"
              :href="accessRequestPath('distribution', item.id)"
            >
              <template #leading
                ><Key class="size-4" aria-hidden="true"
              /></template>
              {{ t('discovery.access.request') }}
            </Button>
            <Button
              v-if="httpUrl(item.accessURL)"
              :variant="closed ? 'secondary' : 'primary'"
              :href="httpUrl(item.accessURL)"
            >
              {{ t('discovery.distribution.download') }}
            </Button>
            <CopyButton
              variant="secondary"
              :value="item.accessURL"
              :label="t('discovery.distribution.copyUrl')"
              :copied-label="t('discovery.distribution.copied')"
              :failed-label="t('discovery.distribution.copyFailed')"
            />
            <Button
              v-for="entry in toolLinks"
              :key="entry.tool.id"
              :href="entry.href"
            >
              {{ localized(entry.tool.detail, lang).title }}
            </Button>
          </div>
        </template>
      </DistributionHeader>

      <Alert
        v-if="closed && active === 'overview'"
        tone="warning"
        class="mt-6"
        data-test="closed-notice"
      >
        {{
          t(
            accessPlan.providers.length > 1
              ? 'discovery.distribution.closedMany'
              : 'discovery.distribution.closedOne',
            { providers: closedProviders },
          )
        }}
      </Alert>

      <div class="mt-6 sm:mt-8">
        <OverviewTab
          v-if="active === 'overview'"
          :distribution="item"
          :dataset="dataset.data.value"
          :schema="schema.data.value"
          :siblings="siblings"
          :service="service"
          :parts="partItems"
          :has-more-parts="Boolean(parts.hasNextPage.value)"
          :loading-parts="parts.isFetchingNextPage.value"
          @more-parts="parts.fetchNextPage()"
        />
        <QueryState
          v-else-if="active === 'getData'"
          :loading="serviceLoading"
          :error="serviceError"
          @retry="retryService"
        >
          <GetDataTab
            :distribution="item"
            :service="service"
            :console-url="config.appUrls.console"
          />
        </QueryState>
        <DistributionMap v-else-if="active === 'map'" :distribution="item" />
        <QueryState
          v-else-if="active === 'schema'"
          :loading="schema.isPending.value"
          :error="schema.error.value"
          @retry="schema.refetch()"
        >
          <SchemaTab v-if="schema.data.value" :schema="schema.data.value" />
        </QueryState>
        <LiveTab
          v-else-if="active === 'sample' && live"
          :key="item.id"
          :feed="live"
        />
        <ContentSampleTab
          v-else-if="active === 'sample' && contentSample"
          :key="item.id"
          :url="contentSample"
        />
      </div>
    </template>
  </div>
</template>
