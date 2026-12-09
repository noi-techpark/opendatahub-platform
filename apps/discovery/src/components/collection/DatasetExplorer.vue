<script setup lang="ts">
import { Search, SlidersHorizontal } from '@lucide/vue'
import {
  ActiveFilters,
  Button,
  Drawer,
  EmptyState,
  Select,
  TextInput,
  useMediaQuery,
} from 'opendatahub-vue-design'
import {
  datasetPageSizes,
  type CollectionAccess,
  type DatasetSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, toRef } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useDatasetTable } from '../../composables/use-dataset-table.ts'
import UrlOverflow from '../UrlOverflow.vue'
import DatasetFilterControls from './DatasetFilterControls.vue'
import DatasetPagination from './DatasetPagination.vue'
import DatasetsTable from './DatasetsTable.vue'

const props = defineProps<{
  datasets: DatasetSummary[]
  /** The collection's own access level, as the catalog projects it: it decides whether the table has an Access column and the choice between open and on request. */
  access?: CollectionAccess
}>()

const { t } = useMessages()
const { number } = useContentLanguage()
// Open and on request are chosen between only where both exist; the column is there wherever some are on request.
const choiceOffered = computed(() => props.access === 'partly')
const columnShown = computed(
  () => props.access === 'partly' || props.access === 'closed',
)
const table = useDatasetTable(toRef(props, 'datasets'), choiceOffered)
const { state, window } = table

const isWide = useMediaQuery('(min-width: 768px)')
const panelOpen = ref(false)
const sheetOpen = ref(false)

const filterCount = computed(() => table.chips.value.length)
const total = computed(() => props.datasets.length)
const matching = computed(() => table.matching.value.length)

const sizeOptions = computed(() =>
  datasetPageSizes.map((size) => ({
    value: String(size),
    label: String(size),
  })),
)

const narrowed = computed(() => matching.value !== total.value)
const summary = computed(() => {
  if (matching.value === total.value) {
    return total.value === 1
      ? t('discovery.collection.table.countOne')
      : t('discovery.collection.table.count', { count: number(total.value) })
  }
  return matching.value === 1
    ? t('discovery.collection.table.matchingOne', {
        total: number(total.value),
      })
    : t('discovery.collection.table.matching', {
        count: number(matching.value),
        total: number(total.value),
      })
})
const range = computed(() =>
  t('discovery.collection.table.pagination.range', {
    from: number(window.value.from),
    to: number(window.value.to),
    total: number(matching.value),
  }),
)
const showLabel = computed(() =>
  matching.value === 1
    ? t('discovery.collection.table.showOne')
    : t('discovery.collection.table.showCount', {
        count: number(matching.value),
      }),
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-start gap-2">
      <TextInput
        v-model="table.draft.value"
        data-tour="dataset-search"
        :label="t('discovery.collection.table.searchLabel')"
        hide-label
        autocomplete="off"
        :placeholder="t('discovery.collection.table.searchPlaceholder')"
      >
        <template #leading><Search /></template>
      </TextInput>
      <Button
        class="shrink-0"
        :aria-haspopup="isWide ? undefined : 'dialog'"
        :aria-expanded="isWide ? panelOpen : sheetOpen"
        :aria-controls="isWide ? 'dataset-filters' : undefined"
        @click="isWide ? (panelOpen = !panelOpen) : (sheetOpen = true)"
      >
        <template #leading>
          <SlidersHorizontal class="size-4" aria-hidden="true" />
        </template>
        {{
          filterCount
            ? t('discovery.collection.table.filtersActive', {
                count: filterCount,
              })
            : t('discovery.collection.table.filters')
        }}
      </Button>
    </div>
    <UrlOverflow :overflow="table.overflow.value" />

    <section
      v-if="isWide && panelOpen"
      id="dataset-filters"
      :aria-label="t('discovery.collection.table.filtersLabel')"
      class="rounded-control border-line bg-surface-sunken border p-5"
    >
      <DatasetFilterControls :table="table" />
    </section>

    <Drawer
      v-if="!isWide"
      v-model:open="sheetOpen"
      :title="t('discovery.collection.table.sheetTitle')"
      :close-label="t('common.close')"
      side="bottom"
    >
      <p class="sr-only" role="status">{{ summary }}</p>
      <div class="p-4">
        <DatasetFilterControls :table="table" />
      </div>
      <template #footer>
        <div class="flex items-center justify-between gap-3">
          <Button
            variant="link"
            :disabled="!filterCount"
            @click="table.clear()"
          >
            {{ t('discovery.collection.table.clearAll') }}
          </Button>
          <Button variant="primary" @click="sheetOpen = false">
            {{ showLabel }}
          </Button>
        </div>
      </template>
    </Drawer>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p
        :class="narrowed ? 'text-body font-semibold' : 'sr-only'"
        role="status"
      >
        {{ summary }}
      </p>
      <ActiveFilters
        :filters="table.chips.value"
        :heading="t('discovery.collection.table.filteredBy')"
        :clear-label="t('discovery.collection.table.clearAll')"
        :remove-label="t('discovery.collection.table.removeFilter')"
        @remove="table.remove"
        @clear="table.clear()"
      />
    </div>

    <EmptyState v-if="!matching">
      {{ t('discovery.collection.table.empty') }}
      <template #action>
        <Button @click="table.clear()">
          {{ t('discovery.collection.table.clearFilters') }}
        </Button>
      </template>
    </EmptyState>

    <DatasetsTable
      v-else
      :datasets="table.rows.value"
      :show-access="columnShown"
    >
      <template #footer>
        <div
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
        >
          <Select
            :model-value="String(state.pagesize)"
            :label="t('discovery.collection.table.sizeLabel')"
            :prefix="t('discovery.collection.table.sizePrefix')"
            :options="sizeOptions"
            @update:model-value="table.setPageSize(Number($event))"
          />
          <DatasetPagination
            :page="window.page"
            :page-count="window.pageCount"
            @update:page="table.setPage"
          >
            {{ range }}
          </DatasetPagination>
        </div>
      </template>
    </DatasetsTable>
  </div>
</template>
