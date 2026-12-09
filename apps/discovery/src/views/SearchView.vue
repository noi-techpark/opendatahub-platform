<script setup lang="ts">
import {
  ActiveFilters,
  Button,
  EmptyState,
  FilterLayout,
  SearchBar,
  containerPadding,
  type SelectOption,
} from 'opendatahub-vue-design'
import { effectiveSort, type SearchSort } from '@opendatahub/catalog-ui'
import {
  pageSize,
  useCollectionOverview,
  useSearch,
} from '@opendatahub/catalog-ui/vue'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, ref, watch } from 'vue'
import AreaFilterDialog from '../components/search/AreaFilterDialog.vue'
import CollectionResultCard from '../components/search/CollectionResultCard.vue'
import FilterSidebar from '../components/search/FilterSidebar.vue'
import DiscoveryFooter from '../components/DiscoveryFooter.vue'
import QueryState from '../components/QueryState.vue'
import UrlOverflow from '../components/UrlOverflow.vue'
import ResultsPagination from '../components/search/ResultsPagination.vue'
import { useActiveFilters } from '../composables/use-active-filters.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useSearchState } from '../composables/use-search-state.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { number } = useContentLanguage()
const search = useSearchState()
const requestedPage = computed(() => search.state.value.page)
const results = useSearch(search.request, requestedPage)
const overview = useCollectionOverview()
const { chips, remove } = useActiveFilters(search)

usePageTitle(() => t('discovery.search.heading'))

const draft = ref(search.state.value.q)
watch(
  () => search.state.value.q,
  (q) => {
    draft.value = q
  },
)

const sortOptions = computed<SelectOption[]>(() => {
  const ranked = Boolean(search.state.value.q || search.state.value.shape)
  const order: SearchSort[] = ranked
    ? ['relevance', 'modified', 'title']
    : ['modified', 'title']
  return order.map((value) => ({
    value,
    label: t(`discovery.search.sort.${value}`),
  }))
})

const sort = computed(() => effectiveSort(search.state.value))

const areaOpen = ref(false)

const count = computed(() =>
  results.total.value === 1
    ? t('discovery.search.countOne')
    : t('discovery.search.count', { count: number(results.total.value) }),
)
const catalogTotal = computed(() => overview.data.value?.total)

// The results line takes the focus and the view after a change of page, so a keyboard or screen
// reader user lands on the new results and not on the pagination they used.
const summary = ref<HTMLElement | null>(null)
watch(
  () => results.page.value,
  async (page, before) => {
    if (before === undefined || before === page) return
    await nextTick()
    summary.value?.focus({ preventScroll: true })
    summary.value?.scrollIntoView({ block: 'start' })
  },
)

// A link to a page past the last one lands on the last. The page count of the search shown while
// another loads belongs to the old search, so only a settled answer decides.
watch(
  [
    () => results.pageCount.value,
    requestedPage,
    () => results.query.isPlaceholderData.value,
  ],
  ([pageCount, page, placeholder]) => {
    if (placeholder) return
    if (pageCount > 0 && page > pageCount) void search.correctPage(pageCount)
  },
)

const range = computed(() => {
  const from = (results.page.value - 1) * pageSize + 1
  return t('discovery.search.pagination.range', {
    from: number(from),
    to: number(from + results.items.value.length - 1),
    total: number(results.total.value),
  })
})

const pageOf = computed(() =>
  t('discovery.search.pagination.summary', {
    page: number(results.page.value),
    pages: number(results.pageCount.value),
  }),
)

const settled = computed(() => !results.query.isPending.value)
</script>

<template>
  <h1 class="sr-only">{{ t('discovery.search.heading') }}</h1>
  <section class="border-line border-b">
    <div :class="[containerPadding, 'flex flex-col gap-4 py-5 sm:py-7']">
      <SearchBar
        v-model:query="draft"
        data-tour="search-bar"
        :sort="sort"
        :sort-options="sortOptions"
        :placeholder="t('discovery.search.placeholder')"
        :input-label="t('discovery.search.placeholder')"
        :submit-label="t('discovery.search.submit')"
        :sort-label="t('discovery.search.sortLabel')"
        :sort-prefix="t('discovery.search.sortPrefix')"
        :clear-label="t('discovery.search.clearQuery')"
        @update:sort="(value) => search.setSort(value as SearchSort)"
        @submit="search.setQuery"
        @clear="search.setQuery('')"
      />
      <ActiveFilters
        :filters="chips"
        :heading="t('discovery.search.activeFilters')"
        :clear-label="t('discovery.search.clearAll')"
        :remove-label="t('discovery.search.removeFilter')"
        @remove="remove"
        @clear="search.clearFilters"
      />
      <UrlOverflow :overflow="search.overflow.value" />
    </div>
  </section>

  <FilterLayout
    :filter-count="search.activeCount.value"
    :filters-label="t('discovery.search.filters')"
    :apply-label="t('discovery.search.showResults')"
  >
    <template #filters>
      <FilterSidebar
        :state="search.state.value"
        :facets="results.facets.value"
        @toggle="search.toggle"
        @geospatial="search.setGeospatial"
        @coverage="search.setCoverage"
        @area="areaOpen = true"
      />
    </template>

    <div :class="[containerPadding, 'flex min-w-0 flex-1 flex-col gap-4 py-6']">
      <QueryState
        :loading="!settled"
        :error="results.query.error.value"
        @retry="results.query.refetch()"
      >
        <div
          class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"
        >
          <p
            ref="summary"
            tabindex="-1"
            class="text-ui text-ink-muted outline-none"
            aria-live="polite"
          >
            <I18nT
              v-if="
                catalogTotal !== undefined &&
                catalogTotal >= results.total.value &&
                results.total.value !== 1
              "
              keypath="discovery.search.countOf"
              tag="span"
              scope="global"
            >
              <template #count>
                <strong class="text-ink">{{
                  number(results.total.value)
                }}</strong>
              </template>
              <template #total>{{ number(catalogTotal) }}</template>
            </I18nT>
            <strong v-else class="text-ink">{{ count }}</strong>
            <template v-if="results.pageCount.value > 1">
              · {{ pageOf }}
            </template>
          </p>
          <ResultsPagination
            v-if="results.pageCount.value > 1"
            position="top"
            class="shrink-0"
            :page="results.page.value"
            :page-count="results.pageCount.value"
            @update:page="(page: number) => search.setPage(page)"
          />
        </div>

        <EmptyState v-if="results.total.value === 0">
          {{ t('discovery.search.empty') }}
          <template #action>
            <Button @click="search.clearFilters">
              {{ t('discovery.search.clearFilters') }}
            </Button>
          </template>
        </EmptyState>

        <ul
          v-else
          class="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"
          :aria-busy="results.query.isPlaceholderData.value"
        >
          <li v-for="collection in results.items.value" :key="collection.id">
            <CollectionResultCard :collection="collection" />
          </li>
        </ul>

        <ResultsPagination
          v-if="results.pageCount.value > 1"
          position="bottom"
          :page="results.page.value"
          :page-count="results.pageCount.value"
          @update:page="(page: number) => search.setPage(page)"
        >
          {{ range }}
        </ResultsPagination>
      </QueryState>
    </div>
  </FilterLayout>

  <AreaFilterDialog
    v-model:open="areaOpen"
    :shape="search.state.value.shape"
    @apply="search.setShape"
  />
  <DiscoveryFooter />
</template>
