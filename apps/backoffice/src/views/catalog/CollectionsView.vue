<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  SearchBar,
  Tag,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { standardKeys, natureKeys, natureTones } from '../../catalog/labels.ts'
import { localized } from '../../catalog/text.ts'
import PagedList from '../../components/paging/PagedList.vue'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import QueryState from '../../components/QueryState.vue'
import { isPastTheEnd, pageSizes } from '../../api/paging.ts'
import { useAdminCollections } from '../../composables/use-admin.ts'
import { useShownPage } from '../../composables/use-paging.ts'
import { pageSizeOf } from '../paging.url.ts'
import { collectionsUrl } from './collections.url.ts'

const { t } = useMessages()
const { current } = useLocale()

const url = useUrlState(collectionsUrl, { router: useRouter() })
const q = computed(() => url.state.value.q)
const text = ref(q.value)
watch(q, (applied) => {
  text.value = applied
})
const asked = computed(() => url.state.value.page)
const pageSize = computed(() => pageSizeOf(url.state.value))
const last = ref<number>()
const page = useShownPage({
  page: asked,
  last,
  identity: () => [q.value, pageSize.value],
})
const collections = useAdminCollections(q, page, pageSize)
watch(
  () =>
    collections.data.value && !collections.isPlaceholderData.value
      ? Math.max(1, collections.data.value.totalPages)
      : undefined,
  (pages) => {
    last.value = pages
  },
  { immediate: true, flush: 'sync' },
)
const items = computed(() => collections.data.value?.items ?? [])
const total = computed(() => collections.data.value?.total ?? 0)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'collection',
    label: t('backoffice.catalog.collections.columns.collection'),
    mobile: 'title',
  },
  {
    key: 'standards',
    label: t('backoffice.catalog.collections.columns.standards'),
  },
  {
    key: 'natures',
    label: t('backoffice.catalog.collections.columns.natures'),
  },
  {
    key: 'owners',
    label: t('backoffice.catalog.collections.columns.providers'),
  },
])
const rows = computed(() =>
  items.value.map((item) => ({
    ...item,
    collection: item.id,
    owners: item.owners.map((owner) => owner.name).join(', '),
  })),
)
</script>

<template>
  <ListPage
    :title="t('backoffice.catalog.collections.title')"
    :description="t('backoffice.catalog.collections.description')"
    :count="total"
  >
    <template #actions>
      <Button variant="primary" href="/catalog/collections/new">
        {{ t('backoffice.catalog.collections.new') }}
      </Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
    <div role="search" :aria-label="t('backoffice.catalog.collections.filter')">
      <SearchBar
        v-model:query="text"
        :placeholder="t('backoffice.catalog.collections.searchPlaceholder')"
        :input-label="t('backoffice.catalog.collections.searchLabel')"
        :submit-label="t('backoffice.list.search')"
        @submit="url.set({ q: text, page: 1 })"
      />
    </div>
    <QueryState
      :loading="
        collections.isPending.value || isPastTheEnd(collections.data.value)
      "
      :error="collections.error.value"
      @retry="collections.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{ t('backoffice.catalog.collections.empty') }}
      </EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="collections.data.value?.totalPages ?? 1"
        :total="total"
        :size-choices="pageSizes"
        :name="t('backoffice.catalog.collections.title')"
        :busy="collections.isPlaceholderData.value"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="id"
          :caption="t('backoffice.catalog.collections.title')"
        >
          <template #cell-collection="{ row }">
            <RouterLink
              :to="`/catalog/collections/${encodeURIComponent(row.id)}`"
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
      </PagedList>
    </QueryState>
  </ListPage>
</template>
