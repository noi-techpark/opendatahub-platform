<script setup lang="ts">
import { Search } from '@lucide/vue'
import {
  Button,
  DataTable,
  EmptyState,
  SegmentedControl,
  TextInput,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { subjectName } from '@opendatahub/catalog-ui'
import {
  ChangelogTags,
  ChangelogTime,
} from '@opendatahub/catalog-ui/vue/changelog'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { isPastTheEnd, pageSizes } from '../../api/paging.ts'
import type { ChangelogState } from '../../api/types.ts'
import { stateKeys } from '../../changelog/labels.ts'
import ChangelogStateTag from '../../components/changelog/ChangelogStateTag.vue'
import ListPage from '../../components/ListPage.vue'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import { useAdminChangelog } from '../../composables/use-changelog.ts'
import { useShownPage } from '../../composables/use-paging.ts'
import { pageSizeOf } from '../paging.url.ts'
import { changelogListUrl } from './changelog.url.ts'

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.changelog'
/** How long typing pauses before the search is sent, in milliseconds. */
const searchPause = 300
const url = useUrlState(changelogListUrl, { router: useRouter() })

const state = computed(() => url.state.value.state)
const pageSize = computed(() => pageSizeOf(url.state.value))
const last = ref<number>()
const page = useShownPage({
  page: () => url.state.value.page,
  last,
  identity: () => [state.value, url.state.value.q, pageSize.value],
})
const entries = useAdminChangelog(
  state,
  () => url.state.value.q,
  page,
  pageSize,
)
watch(
  () =>
    entries.data.value && !entries.isPlaceholderData.value
      ? Math.max(1, entries.data.value.totalPages)
      : undefined,
  (pages) => {
    last.value = pages
  },
  { immediate: true, flush: 'sync' },
)
const items = computed(() => entries.data.value?.items ?? [])
const total = computed(() => entries.data.value?.total ?? 0)

const filter = computed({
  get: () => state.value ?? 'all',
  set: (value: string) =>
    url.set({
      state: value === 'all' ? undefined : (value as ChangelogState),
      page: 1,
    }),
})
const filters = computed(() => [
  { value: 'all', label: t(`${area}.states.all`) },
  ...(['draft', 'scheduled', 'published'] as const).map((value) => ({
    value,
    label: t(stateKeys[value]),
  })),
])

// The catalog searches the titles; what is typed is sent once typing pauses, from the first page.
const q = computed(() => url.state.value.q)
const query = ref(q.value)
watch(q, (applied) => {
  if (applied !== query.value.trim()) query.value = applied
})
let typing: ReturnType<typeof setTimeout> | undefined
watch(query, (typed) => {
  clearTimeout(typing)
  typing = setTimeout(() => {
    if (typed.trim() !== q.value) url.set({ q: typed.trim(), page: 1 })
  }, searchPause)
})
onBeforeUnmount(() => clearTimeout(typing))

const rows = computed(() =>
  items.value.map((entry) => ({
    ...entry,
    names: entry.subjects
      .map((subject) => subjectName(subject, current.value))
      .join(', '),
  })),
)

const columns = computed<DataTableColumn[]>(() => [
  { key: 'title', label: t(`${area}.columns.title`), mobile: 'title' },
  { key: 'kind', label: t(`${area}.columns.kind`), mobile: 'meta' },
  { key: 'severity', label: t(`${area}.columns.severity`), mobile: 'meta' },
  { key: 'published', label: t(`${area}.columns.published`), mobile: 'meta' },
  { key: 'effective', label: t(`${area}.columns.effective`) },
  { key: 'names', label: t(`${area}.columns.subjects`) },
  { key: 'state', label: t(`${area}.columns.state`), mobile: 'meta' },
])
</script>

<template>
  <ListPage
    :title="t(`${area}.title`)"
    :description="t(`${area}.description`)"
    :count="total"
  >
    <template #actions>
      <Button variant="primary" href="/catalog/changelog/new">
        {{ t(`${area}.new`) }}
      </Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
    <div class="flex flex-wrap items-center gap-3">
      <div class="w-80 max-w-full">
        <TextInput
          v-model="query"
          type="search"
          :label="t(`${area}.search`)"
          hide-label
          :placeholder="t(`${area}.search`)"
          autocomplete="off"
        >
          <template #leading><Search /></template>
        </TextInput>
      </div>
      <SegmentedControl
        v-model="filter"
        size="sm"
        :options="filters"
        :aria-label="t(`${area}.stateFilter`)"
      />
    </div>
    <QueryState
      :loading="entries.isPending.value || isPastTheEnd(entries.data.value)"
      :error="entries.error.value"
      @retry="entries.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{ q ? t(`${area}.noMatch`, { query: q }) : t(`${area}.empty`) }}
      </EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="entries.data.value?.totalPages ?? 1"
        :total="total"
        :size-choices="pageSizes"
        :name="t(`${area}.title`)"
        :busy="entries.isPlaceholderData.value"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="id"
          :caption="t(`${area}.title`)"
          dense
          min-width="min-w-[64rem]"
        >
          <template #cell-title="{ row }">
            <RouterLink
              :to="`/catalog/changelog/${encodeURIComponent(row.id)}`"
              class="font-semibold underline"
            >
              {{ row.title[current] ?? row.title.en }}
            </RouterLink>
          </template>
          <template #cell-kind="{ row }">
            <ChangelogTags :entry="row" :lang="current" only="kind" />
          </template>
          <template #cell-severity="{ row }">
            <ChangelogTags :entry="row" :lang="current" only="severity" />
          </template>
          <template #cell-published="{ row }">
            <ChangelogTime
              v-if="row.publishedAt"
              :value="row.publishedAt"
              :lang="current"
            />
            <span v-else class="text-ink-muted">—</span>
          </template>
          <template #cell-effective="{ row }">
            <ChangelogTime
              v-if="row.effectiveAt"
              :value="row.effectiveAt"
              :lang="current"
            />
          </template>
          <template #cell-state="{ row }">
            <ChangelogStateTag :state="row.state" />
          </template>
        </DataTable>
      </PagedList>
    </QueryState>
  </ListPage>
</template>
