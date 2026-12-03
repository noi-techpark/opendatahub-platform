<script setup lang="ts">
import { Search, SlidersHorizontal } from '@lucide/vue'
import {
  ActiveFilters,
  Button,
  Drawer,
  EmptyState,
  SegmentedControl,
  Select,
  TextInput,
  useMediaQuery,
} from 'opendatahub-vue-design'
import {
  distributionPageSizes,
  distributionSorts,
  type DatasetAccess,
  type DistributionAccess,
  type DistributionSort,
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, toRef } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useDistributionTable } from '../../composables/use-distribution-table.ts'
import UrlOverflow from '../UrlOverflow.vue'
import DistributionFilterControls from './DistributionFilterControls.vue'
import DistributionPagination from './DistributionPagination.vue'
import DistributionsTable from './DistributionsTable.vue'

const props = defineProps<{
  distributions: DistributionSummary[]
  /** The dataset's own access level, as the catalog projects it: it decides whether the table has an Access column and the choice between open and on request. */
  access?: DatasetAccess
}>()

const { t } = useMessages()
const { number } = useContentLanguage()
// Open and on request are chosen between only where both exist; the column is there wherever some are on request.
const choiceOffered = computed(() => props.access === 'partly')
const columnShown = computed(
  () => props.access === 'partly' || props.access === 'closed',
)
const table = useDistributionTable(toRef(props, 'distributions'), choiceOffered)
const { state, window } = table

const isWide = useMediaQuery('(min-width: 768px)')
const panelOpen = ref(false)
const sheetOpen = ref(false)

const accessOptions = computed(() =>
  (['all', 'open', 'closed'] as const).map((value) => ({
    value,
    label: `${t(`discovery.dataset.table.access.${value}`)} ${number(table.accessCounts.value[value])}`,
  })),
)

const filterCount = computed(() => table.chips.value.length)
const total = computed(() => props.distributions.length)
const matching = computed(() => table.matching.value.length)

const sortOptions = computed(() =>
  distributionSorts.map((value) => ({
    value,
    label: t(`discovery.dataset.table.sort.${value}`),
  })),
)
const sizeOptions = computed(() =>
  distributionPageSizes.map((size) => ({
    value: String(size),
    label: String(size),
  })),
)

const summary = computed(() => {
  if (matching.value === total.value) {
    return total.value === 1
      ? t('discovery.dataset.table.countOne')
      : t('discovery.dataset.table.count', { count: number(total.value) })
  }
  return matching.value === 1
    ? t('discovery.dataset.table.matchingOne', { total: number(total.value) })
    : t('discovery.dataset.table.matching', {
        count: number(matching.value),
        total: number(total.value),
      })
})
const range = computed(() =>
  t('discovery.dataset.table.pagination.range', {
    from: number(window.value.from),
    to: number(window.value.to),
    total: number(matching.value),
  }),
)
const showLabel = computed(() =>
  matching.value === 1
    ? t('discovery.dataset.table.showOne')
    : t('discovery.dataset.table.showCount', { count: number(matching.value) }),
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <SegmentedControl
      v-if="choiceOffered"
      class="self-start"
      :model-value="table.access.value ?? 'all'"
      :options="accessOptions"
      :aria-label="t('discovery.dataset.table.access.label')"
      @update:model-value="
        table.setAccess(
          $event === 'all' ? undefined : ($event as DistributionAccess),
        )
      "
    />
    <div class="flex items-start gap-2">
      <TextInput
        v-model="table.draft.value"
        :label="t('discovery.dataset.table.searchLabel')"
        hide-label
        autocomplete="off"
        :placeholder="t('discovery.dataset.table.searchPlaceholder')"
      >
        <template #leading><Search /></template>
      </TextInput>
      <Button
        class="shrink-0"
        :aria-haspopup="isWide ? undefined : 'dialog'"
        :aria-expanded="isWide ? panelOpen : sheetOpen"
        :aria-controls="isWide ? 'distribution-filters' : undefined"
        @click="isWide ? (panelOpen = !panelOpen) : (sheetOpen = true)"
      >
        <template #leading>
          <SlidersHorizontal class="size-4" aria-hidden="true" />
        </template>
        {{
          filterCount
            ? t('discovery.dataset.table.filtersActive', { count: filterCount })
            : t('discovery.dataset.table.filters')
        }}
      </Button>
    </div>
    <UrlOverflow :overflow="table.overflow.value" />

    <section
      v-if="isWide && panelOpen"
      id="distribution-filters"
      :aria-label="t('discovery.dataset.table.filtersLabel')"
      class="rounded-control border-line bg-surface-sunken border p-5"
    >
      <DistributionFilterControls :table="table" />
    </section>

    <Drawer
      v-if="!isWide"
      v-model:open="sheetOpen"
      :title="t('discovery.dataset.table.sheetTitle')"
      :close-label="t('common.close')"
      side="bottom"
    >
      <p class="sr-only" role="status">{{ summary }}</p>
      <div class="p-4">
        <DistributionFilterControls :table="table" />
      </div>
      <template #footer>
        <div class="flex items-center justify-between gap-3">
          <Button
            variant="link"
            :disabled="!filterCount"
            @click="table.clear()"
          >
            {{ t('discovery.dataset.table.clearAll') }}
          </Button>
          <Button variant="primary" @click="sheetOpen = false">
            {{ showLabel }}
          </Button>
        </div>
      </template>
    </Drawer>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p class="text-body font-semibold" role="status">{{ summary }}</p>
      <ActiveFilters
        :filters="table.chips.value"
        :heading="t('discovery.dataset.table.filteredBy')"
        :clear-label="t('discovery.dataset.table.clearAll')"
        :remove-label="t('discovery.dataset.table.removeFilter')"
        @remove="table.remove"
        @clear="table.clear()"
      />
    </div>

    <EmptyState v-if="!matching">
      {{ t('discovery.dataset.table.empty') }}
      <template #action>
        <Button @click="table.clear()">
          {{ t('discovery.dataset.table.clearFilters') }}
        </Button>
      </template>
    </EmptyState>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div class="flex flex-wrap items-center gap-2">
          <Select
            :model-value="state.sort"
            :label="t('discovery.dataset.table.sortLabel')"
            :prefix="t('discovery.dataset.table.sortPrefix')"
            :options="sortOptions"
            @update:model-value="table.setSort($event as DistributionSort)"
          />
          <Select
            :model-value="String(state.pagesize)"
            :label="t('discovery.dataset.table.sizeLabel')"
            :prefix="t('discovery.dataset.table.sizePrefix')"
            :options="sizeOptions"
            @update:model-value="table.setPageSize(Number($event))"
          />
        </div>
        <DistributionPagination
          class="ml-auto"
          position="top"
          :page="window.page"
          :page-count="window.pageCount"
          @update:page="table.setPage"
        >
          {{ range }}
        </DistributionPagination>
      </div>

      <DistributionsTable
        :distributions="table.rows.value"
        :show-access="columnShown"
      >
        <template #footer>
          <DistributionPagination
            class="ml-auto w-fit"
            position="bottom"
            :page="window.page"
            :page-count="window.pageCount"
            @update:page="table.setPage"
          >
            {{ range }}
          </DistributionPagination>
        </template>
      </DistributionsTable>
    </template>
  </div>
</template>
