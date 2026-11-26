<script setup lang="ts">
import { Button, ChoiceChip, EmptyState, SearchBar } from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import SelectField from '../../components/form/SelectField.vue'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import DistributionRowCard from '../../components/pipelines/distributions/DistributionRowCard.vue'
import NextRunsPanel from '../../components/pipelines/distributions/NextRunsPanel.vue'
import TestRunDialog, {
  type TestRunTarget,
} from '../../components/pipelines/distributions/TestRunDialog.vue'
import {
  emptyResolution,
  isFiltered,
  matchesQuery,
  matchesRow,
  needsResolution,
  sortRows,
  statusChoices,
  type DistributionRow,
} from '../../components/pipelines/distributions/distributions.ts'
import AllPipelinesSwitch from '../../components/pipelines/pause/AllPipelinesSwitch.vue'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import {
  useAllDistributions,
  useResolvedDistributions,
} from '../../composables/use-engine-distributions.ts'
import {
  useBindings,
  useFlows,
  usePauses,
} from '../../composables/use-engine.ts'
import { lastPage, pageSizes, slicePage } from '../../api/paging.ts'
import { natureKeys, standardKeys } from '../../catalog/labels.ts'
import { useLastPageGuard } from '../../composables/use-paging.ts'
import {
  distributionFilter,
  distributionsUrl,
  type DistributionsUrlState,
} from './distributions.url.ts'
import { pageSizeOf } from '../paging.url.ts'

const { t } = useMessages()

function key(name: string) {
  return `backoffice.pipelines.engineDistributions.${name}` as MessageKey
}

const url = useUrlState(distributionsUrl, { router: useRouter() })
const filter = computed(() => distributionFilter(url.state.value))
const page = computed(() => url.state.value.page)
const pageSize = computed(() => pageSizeOf(url.state.value))

const list = useAllDistributions(() => ({
  standard: filter.value.standard,
  nature: filter.value.nature,
}))
const flows = useFlows()
const bindings = useBindings({})
const pauses = usePauses()
const dialog = ref<InstanceType<typeof TestRunDialog>>()

const flowOptions = computed(() => [
  { value: '', label: t(key('anyFlow')) },
  ...(flows.data.value ?? [])
    .filter((item) => item.target === 'distribution')
    .map((item) => ({ value: item.name, label: item.name })),
])
const standardOptions = computed(() => [
  { value: '', label: t('backoffice.pipelines.words.anyStandard') },
  ...Object.entries(standardKeys).map(([value, label]) => ({
    value,
    label: t(label),
  })),
])
const natureOptions = computed(() => [
  { value: '', label: t('backoffice.pipelines.words.anyNature') },
  ...Object.entries(natureKeys).map(([value, label]) => ({
    value,
    label: t(label),
  })),
])
const statusOptions = computed(() => statusChoices(t))
const sortOptions = computed(() => [
  { value: 'id', label: t(key('sortId')) },
  { value: 'next', label: t(key('sortNext')) },
])

const listed = computed(() =>
  [...(list.data.value ?? [])]
    .filter((summary) => matchesQuery(summary, filter.value))
    .sort((a, b) => a.id.localeCompare(b.id)),
)
// The engine resolves every distribution in a few requests, so the filters that read what it
// resolved have everything they need; the rows on screen are the first of the matching ones.
const resolver = useResolvedDistributions(() => ({
  standard: filter.value.standard,
  nature: filter.value.nature,
}))

const rows = computed<DistributionRow[]>(() =>
  listed.value.map((summary) => {
    const found = resolver.resolutionOf(summary.id)
    if (found && !found.ok)
      return { summary, state: 'error', message: found.message }
    if (found) return { summary, state: 'ready', resolved: found.value }
    if (!resolver.settled.value) return { summary, state: 'pending' }
    return { summary, state: 'ready', resolved: emptyResolution(summary) }
  }),
)
const matching = computed(() =>
  sortRows(
    rows.value.filter((row) =>
      matchesRow(row, filter.value, pauses.data.value ?? []),
    ),
    filter.value,
  ),
)
const visibleRows = computed(() =>
  slicePage(matching.value, page.value, pageSize.value),
)
const pending = computed(
  () => rows.value.filter((row) => row.state === 'pending').length,
)
const resolving = computed(
  () => needsResolution(filter.value) && pending.value > 0,
)

useLastPageGuard({
  page,
  last: () =>
    list.data.value && !resolving.value
      ? lastPage(matching.value.length, pageSize.value)
      : undefined,
  goTo: (last) => url.set({ page: last }, { history: 'replace' }),
})

// A change of what the list shows starts it again at the first page.
function change(patch: Partial<DistributionsUrlState>) {
  url.set({ ...patch, page: 1 })
}

function choose(key: 'standard' | 'nature' | 'status', value: string) {
  change({ [key]: value || undefined } as Partial<DistributionsUrlState>)
}

function openTest(target: TestRunTarget) {
  dialog.value?.open(target)
}

const requestNote = computed(() => {
  const count = resolver.requests.value
  return count
    ? t(key(count === 1 ? 'requestsOne' : 'requestsMany'), { count })
    : ''
})
</script>

<template>
  <ListPage
    :title="t('backoffice.pipelines.titles.distributions')"
    :description="t(key('description'))"
  >
    <template #actions>
      <AllPipelinesSwitch />
    </template>
    <PauseBanner manage />
    <UrlOverflow :overflow="url.overflow.value" />
    <NextRunsPanel :flow="filter.flow" />
    <div
      class="flex flex-col gap-3"
      role="search"
      :aria-label="t(key('filter'))"
    >
      <SearchBar
        :query="filter.q"
        :placeholder="t(key('searchPlaceholder'))"
        :input-label="t(key('search'))"
        :submit-label="t('backoffice.list.search')"
        @update:query="change({ q: $event })"
      />
      <div class="grid items-end gap-4 md:grid-cols-3 xl:grid-cols-5">
        <SelectField
          :model-value="filter.standard"
          :label="t(key('standard'))"
          :options="standardOptions"
          @update:model-value="choose('standard', $event)"
        />
        <SelectField
          :model-value="filter.nature"
          :label="t(key('nature'))"
          :options="natureOptions"
          @update:model-value="choose('nature', $event)"
        />
        <SelectField
          :model-value="filter.flow"
          :label="t(key('flow'))"
          :options="flowOptions"
          @update:model-value="change({ flow: $event })"
        />
        <SelectField
          :model-value="filter.status"
          :label="t(key('lastRun'))"
          :options="statusOptions"
          @update:model-value="choose('status', $event)"
        />
        <SelectField
          :model-value="filter.sort"
          :label="t(key('sortBy'))"
          :options="sortOptions"
          @update:model-value="
            change({ sort: $event === 'next' ? 'next' : 'id' })
          "
        />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ChoiceChip
          :selected="filter.pausedOnly"
          @update:selected="change({ paused: $event })"
        >
          {{ t(key('pausedOnly')) }}
        </ChoiceChip>
        <ChoiceChip
          :selected="filter.withoutFlows"
          @update:selected="change({ none: $event })"
        >
          {{ t(key('noPipeline')) }}
        </ChoiceChip>
        <Button v-if="isFiltered(filter)" size="sm" @click="url.reset()">
          {{ t(key('clear')) }}
        </Button>
      </div>
    </div>
    <QueryState
      :loading="list.isPending.value"
      :error="list.error.value"
      @retry="list.refetch()"
    >
      <p class="text-body-sm text-ink-muted" data-testid="summary">
        {{
          resolving
            ? t(key('resolving'), { pending, total: rows.length })
            : t(key('summary'), {
                matching: matching.length,
                total: list.data.value?.length ?? 0,
              })
        }}
        {{ requestNote }}
      </p>
      <EmptyState v-if="!visibleRows.length && !resolving">
        {{
          list.data.value?.length ? t(key('noMatch')) : t(key('noneRegistered'))
        }}
      </EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="lastPage(matching.length, pageSize)"
        :total="matching.length"
        :size-choices="pageSizes"
        :name="t('backoffice.pipelines.titles.distributions')"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <ul
          class="flex flex-col gap-4"
          :aria-label="t('backoffice.pipelines.titles.distributions')"
        >
          <li v-for="row in visibleRows" :key="row.summary.id">
            <DistributionRowCard
              :row="row"
              :filter="filter"
              :bindings="bindings.data.value ?? []"
              @test-run="openTest"
            />
          </li>
        </ul>
      </PagedList>
    </QueryState>
    <TestRunDialog ref="dialog" />
  </ListPage>
</template>
