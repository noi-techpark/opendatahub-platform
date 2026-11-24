<script setup lang="ts">
import {
  ActiveFilters,
  Button,
  EmptyState,
  FilterLayout,
  Pagination,
  SearchBar,
  containerPadding,
  type SelectOption,
} from '@odh/design-system'
import { effectiveSort, type SearchSort } from '@opendatahub/catalog-ui'
import {
  pageSize,
  useSearch,
  useSearchState,
} from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import AreaFilterDialog from '../components/search/AreaFilterDialog.vue'
import DatasetResultCard from '../components/search/DatasetResultCard.vue'
import FilterSidebar from '../components/search/FilterSidebar.vue'
import QueryState from '../components/QueryState.vue'
import { useActiveFilters } from '../composables/use-active-filters.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { number } = useContentLanguage()
const search = useSearchState()
const results = useSearch(search.request)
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

const range = computed(() => {
  const from = (results.page.value - 1) * pageSize + 1
  return t('discovery.search.pagination.range', {
    from: number(from),
    to: number(from + results.items.value.length - 1),
    total: number(results.total.value),
  })
})

const settled = computed(() => !results.query.isPending.value)
</script>

<template>
  <h1 class="sr-only">{{ t('discovery.search.heading') }}</h1>
  <section class="border-line border-b">
    <div :class="[containerPadding, 'flex flex-col gap-4 py-5 sm:py-7']">
      <SearchBar
        v-model:query="draft"
        :sort="sort"
        :sort-options="sortOptions"
        :placeholder="t('discovery.search.placeholder')"
        :input-label="t('discovery.search.placeholder')"
        :submit-label="t('discovery.search.submit')"
        :sort-label="t('discovery.search.sortLabel')"
        :sort-prefix="t('discovery.search.sortPrefix')"
        @update:sort="(value) => search.setSort(value as SearchSort)"
        @submit="search.setQuery"
      />
      <ActiveFilters
        :filters="chips"
        :heading="t('discovery.search.activeFilters')"
        :clear-label="t('discovery.search.clearAll')"
        :remove-label="t('discovery.search.removeFilter')"
        @remove="remove"
        @clear="search.clearFilters"
      />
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
        @closed="search.setClosed"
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
        <p class="text-ui text-ink-muted" aria-live="polite">
          <strong class="text-ink">{{ count }}</strong>
        </p>

        <EmptyState v-if="results.items.value.length === 0">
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
          <li v-for="dataset in results.items.value" :key="dataset.id">
            <DatasetResultCard :dataset="dataset" />
          </li>
        </ul>

        <Pagination
          v-if="results.pageCount.value > 1"
          :page="results.page.value"
          :page-count="results.pageCount.value"
          :label="t('discovery.search.pagination.label')"
          :previous-label="t('discovery.search.pagination.previous')"
          :next-label="t('discovery.search.pagination.next')"
          :page-label="
            (page: number) => t('discovery.search.pagination.page', { page })
          "
          @update:page="results.goTo"
        >
          {{ range }}
        </Pagination>
      </QueryState>
    </div>
  </FilterLayout>

  <AreaFilterDialog
    v-model:open="areaOpen"
    :shape="search.state.value.shape"
    @apply="search.setShape"
  />
</template>
