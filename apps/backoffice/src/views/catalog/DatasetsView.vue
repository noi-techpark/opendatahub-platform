<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  SearchBar,
  Tag,
  type DataTableColumn,
} from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { standardKeys, natureKeys, natureTones } from '../../catalog/labels.ts'
import { localized } from '../../catalog/text.ts'
import LoadMore from '../../components/LoadMore.vue'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import QueryState from '../../components/QueryState.vue'
import { useAdminDatasets } from '../../composables/use-admin.ts'
import { datasetsUrl } from './datasets.url.ts'

const { t } = useMessages()
const { current } = useLocale()

const url = useUrlState(datasetsUrl, { router: useRouter() })
const q = computed(() => url.state.value.q)
const text = ref(q.value)
watch(q, (applied) => {
  text.value = applied
})
const datasets = useAdminDatasets(q)
const items = computed(
  () => datasets.data.value?.pages.flatMap((page) => page.items) ?? [],
)
const total = computed(() => datasets.data.value?.pages[0]?.total ?? 0)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'dataset',
    label: t('backoffice.catalog.datasets.columns.dataset'),
    mobile: 'title',
  },
  {
    key: 'standards',
    label: t('backoffice.catalog.datasets.columns.standards'),
  },
  { key: 'natures', label: t('backoffice.catalog.datasets.columns.natures') },
  { key: 'owners', label: t('backoffice.catalog.datasets.columns.providers') },
])
const rows = computed(() =>
  items.value.map((item) => ({
    ...item,
    dataset: item.id,
    owners: item.owners.join(', '),
  })),
)
</script>

<template>
  <ListPage
    :title="t('backoffice.catalog.datasets.title')"
    :description="t('backoffice.catalog.datasets.description')"
    :count="total"
  >
    <template #actions>
      <Button variant="primary" href="/catalog/datasets/new">
        {{ t('backoffice.catalog.datasets.new') }}
      </Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
    <div role="search" :aria-label="t('backoffice.catalog.datasets.filter')">
      <SearchBar
        v-model:query="text"
        :placeholder="t('backoffice.catalog.datasets.searchPlaceholder')"
        :input-label="t('backoffice.catalog.datasets.searchLabel')"
        :submit-label="t('backoffice.list.search')"
        @submit="url.set({ q: text })"
      />
    </div>
    <QueryState
      :loading="datasets.isPending.value"
      :error="datasets.error.value"
      @retry="datasets.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{ t('backoffice.catalog.datasets.empty') }}
      </EmptyState>
      <template v-else>
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="id"
          :caption="t('backoffice.catalog.datasets.title')"
        >
          <template #cell-dataset="{ row }">
            <RouterLink
              :to="`/catalog/datasets/${encodeURIComponent(row.id)}`"
              class="font-semibold underline"
            >
              {{ localized(row.detail, current).title }}
            </RouterLink>
            <span class="text-caption text-ink-muted block font-mono">{{
              row.id
            }}</span>
          </template>
          <template #cell-standards="{ row }">
            <span class="flex flex-wrap gap-1">
              <Tag
                v-for="standard in row.standards"
                :key="standard"
                tone="dark"
              >
                {{ t(standardKeys[standard]) }}
              </Tag>
            </span>
          </template>
          <template #cell-natures="{ row }">
            <span class="flex flex-wrap gap-1">
              <Tag
                v-for="nature in row.natures"
                :key="nature"
                :tone="natureTones[nature]"
              >
                {{ t(natureKeys[nature]) }}
              </Tag>
            </span>
          </template>
        </DataTable>
        <LoadMore
          :has-more="Boolean(datasets.hasNextPage.value)"
          :loading="datasets.isFetchingNextPage.value"
          @more="datasets.fetchNextPage()"
        />
      </template>
    </QueryState>
  </ListPage>
</template>
