<script setup lang="ts">
import { Globe, Mail } from '@lucide/vue'
import {
  Breadcrumb,
  Button,
  DatasetHeader,
  EmptyState,
  Panel,
  SectionHeading,
  Select,
  SmartLink,
  Tag,
  container,
  focusRing,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  distributionPageSizes,
  httpUrl,
  isNotFound,
  labelIn,
  localized,
  pageWindow,
} from '@opendatahub/catalog-ui'
import {
  profileProse,
  useDatasets,
  useProfileHtml,
  useProvider,
  useProviderDatasets,
  useProviderDistributions,
} from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import DistributionPagination from '../components/dataset/DistributionPagination.vue'
import DistributionsTable from '../components/dataset/DistributionsTable.vue'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'
import { providerUrl } from './provider.url.ts'

const { t } = useMessages()
const { lang, number } = useContentLanguage()
const route = useRoute()
const id = computed(() => String(route.params.id))
const url = useUrlState(providerUrl, { router: useRouter() })

const provider = useProvider(id)
const item = computed(() => provider.data.value)
const missing = computed(() => isNotFound(provider.error.value))
usePageTitle(() => item.value?.name)

const description = computed(() =>
  item.value?.description
    ? labelIn(item.value.description, lang.value)
    : undefined,
)
const website = computed(() => httpUrl(item.value?.website))
const websiteHost = computed(() =>
  website.value ? new URL(website.value).host.replace(/^www\./, '') : '',
)

const profile = useTemplateRef<HTMLElement>('profile')
useProfileHtml(profile, () => item.value?.profile)

const page = computed(() => url.state.value.page)
const pageSize = computed(() => url.state.value.pagesize)
const distributions = useProviderDistributions(id, page, pageSize)
const rows = computed(() => distributions.data.value?.items ?? [])
const total = computed(() => distributions.data.value?.total ?? 0)
const window = computed(() =>
  pageWindow(total.value, page.value, pageSize.value),
)

// A page beyond the last, from an old link or a shrunk list, is replaced by the last one.
watch(window, (shown) => {
  if (distributions.data.value && shown.page !== page.value) {
    url.set({ page: shown.page }, { history: 'replace' })
    url.flush()
  }
})

// The owned datasets come in one search; only one the provider serves as technical provider alone
// is read by itself, from the cache the dataset page shares.
const owned = useProviderDatasets(id)
const ownedTitles = computed(
  () =>
    new Map(
      (owned.data.value ?? []).map((dataset) => [
        dataset.id,
        localized(dataset.detail, lang.value).title,
      ]),
    ),
)
const otherIds = computed(() =>
  owned.data.value === undefined && !owned.isError.value
    ? []
    : [...new Set(rows.value.map((row) => row.datasetId))].filter(
        (datasetId) => !ownedTitles.value.has(datasetId),
      ),
)
const otherReads = useDatasets(otherIds)
const datasetTitles = computed(
  () =>
    new Map([
      ...ownedTitles.value,
      ...otherReads.value.flatMap((read) =>
        read.data
          ? [[read.id, localized(read.data.detail, lang.value).title] as const]
          : [],
      ),
    ]),
)

const summary = computed(() => {
  if (!item.value) return ''
  const { distributionCount, datasetCount } = item.value
  return t('discovery.provider.summary', {
    distributions:
      distributionCount === 1
        ? t('discovery.provider.summaryDistributionsOne')
        : t('discovery.provider.summaryDistributions', {
            count: number(distributionCount),
          }),
    datasets:
      datasetCount === 1
        ? t('discovery.provider.summaryDatasetsOne')
        : t('discovery.provider.summaryDatasets', {
            count: number(datasetCount),
          }),
  })
})

const sizeOptions = distributionPageSizes.map((size) => ({
  value: String(size),
  label: String(size),
}))
const range = computed(() =>
  t('discovery.dataset.table.pagination.range', {
    from: number(window.value.from),
    to: number(window.value.to),
    total: number(total.value),
  }),
)
const setPage = (value: number) => url.set({ page: value })
const setPageSize = (value: number) => url.set({ pagesize: value, page: 1 })

// Whether the data section shows a table yet: a page change keeps the previous rows while it loads.
const listed = computed(() => distributions.data.value !== undefined)
const hasStory = computed(() => Boolean(item.value?.profile?.trim()))
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.provider.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.provider.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="provider.isPending.value"
      :error="provider.error.value"
      @retry="provider.refetch()"
    />
    <template v-else>
      <div class="text-caption text-ink-muted mb-4">
        <Breadcrumb
          size="sm"
          :label="t('discovery.provider.breadcrumb')"
          :items="[
            { label: t('shell.nav.datasets'), href: '/' },
            { label: item.name },
          ]"
        />
      </div>
      <!-- Desktop: the contact panel beside the title, the story and the data under it. Phone: title, story, contact, data. -->
      <div
        class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-10 lg:gap-y-10"
      >
        <div class="min-w-0 lg:col-start-1">
          <DatasetHeader :title="item.name" :description="description">
            <template #badges>
              <Tag tone="muted">{{ t('discovery.provider.eyebrow') }}</Tag>
            </template>
            <p>{{ t('discovery.provider.thanks', { name: item.name }) }}</p>
          </DatasetHeader>
        </div>

        <section
          v-if="hasStory"
          class="min-w-0 lg:col-start-1"
          aria-labelledby="provider-story"
        >
          <h2 id="provider-story" class="text-title-md mb-4">
            {{ t('discovery.provider.aboutTitle', { name: item.name }) }}
          </h2>
          <div ref="profile" :class="profileProse" />
        </section>

        <aside
          v-if="website || item.email"
          :class="[
            'min-w-0 lg:col-start-2 lg:row-start-1 lg:self-start',
            hasStory ? 'lg:row-span-3' : 'lg:row-span-2',
          ]"
        >
          <Panel :title="t('discovery.provider.contactTitle')">
            <ul class="text-body flex flex-col gap-3">
              <li v-if="website" class="flex items-start gap-2.5">
                <Globe
                  class="text-ink-muted mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span class="flex min-w-0 flex-col">
                  <SmartLink
                    :href="website"
                    :class="[
                      'break-all font-bold underline underline-offset-2',
                      focusRing,
                    ]"
                  >
                    {{ websiteHost }}
                  </SmartLink>
                  <span class="text-caption text-ink-muted">{{
                    t('discovery.provider.externalWebsite')
                  }}</span>
                </span>
              </li>
              <li v-if="item.email" class="flex items-start gap-2.5">
                <Mail
                  class="text-ink-muted mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <SmartLink
                  :href="`mailto:${item.email}`"
                  :aria-label="`${t('discovery.provider.email')}: ${item.email}`"
                  :class="['break-all underline underline-offset-2', focusRing]"
                >
                  {{ item.email }}
                </SmartLink>
              </li>
            </ul>
          </Panel>
        </aside>

        <section
          class="flex min-w-0 flex-col gap-4 lg:col-start-1"
          aria-labelledby="provider-data"
        >
          <SectionHeading
            heading-id="provider-data"
            :title="t('discovery.provider.dataTitle', { name: item.name })"
            :description="summary"
          />
          <QueryState
            v-if="!listed"
            :loading="distributions.isPending.value"
            :error="distributions.error.value"
            @retry="distributions.refetch()"
          />
          <p v-else-if="!total" class="text-body text-ink-muted">
            {{ t('discovery.provider.empty', { name: item.name }) }}
          </p>
          <DistributionsTable
            v-else
            :distributions="rows"
            show-access
            :datasets="datasetTitles"
          >
            <template #footer>
              <div
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
              >
                <Select
                  :model-value="String(pageSize)"
                  :label="t('discovery.dataset.table.sizeLabel')"
                  :prefix="t('discovery.dataset.table.sizePrefix')"
                  :options="sizeOptions"
                  @update:model-value="setPageSize(Number($event))"
                />
                <DistributionPagination
                  :page="window.page"
                  :page-count="window.pageCount"
                  @update:page="setPage"
                >
                  {{ range }}
                </DistributionPagination>
              </div>
            </template>
          </DistributionsTable>
        </section>
      </div>
    </template>
  </div>
</template>
