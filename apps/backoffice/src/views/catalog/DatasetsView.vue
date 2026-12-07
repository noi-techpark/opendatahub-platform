<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  StatusIndicator,
  Tag,
  TextInput,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  healthKeys,
  healthTones,
  lifecycleKeys,
  lifecycleTones,
  natureKeys,
  natureTones,
  standardKeys,
} from '../../catalog/labels.ts'
import { labelIn } from '../../catalog/text.ts'
import ListPage from '../../components/ListPage.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import PagedList from '../../components/paging/PagedList.vue'
import QueryState from '../../components/QueryState.vue'
import { isPastTheEnd, pageSizes } from '../../api/paging.ts'
import { useAdminDatasets } from '../../composables/use-admin.ts'
import { useShownPage } from '../../composables/use-paging.ts'
import { pageSizeOf } from '../paging.url.ts'
import { datasetsUrl } from './datasets.url.ts'

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.catalog.datasets'

const url = useUrlState(datasetsUrl, { router: useRouter() })
const collectionId = computed(() => url.state.value.collection)
const text = ref(collectionId.value)
watch(collectionId, (applied) => {
  text.value = applied
})
const asked = computed(() => url.state.value.page)
const pageSize = computed(() => pageSizeOf(url.state.value))
const last = ref<number>()
const page = useShownPage({
  page: asked,
  last,
  identity: () => [collectionId.value, pageSize.value],
})
const datasets = useAdminDatasets(collectionId, page, pageSize)
const items = computed(() => datasets.data.value?.items ?? [])
watch(
  () =>
    datasets.data.value && !datasets.isPlaceholderData.value
      ? Math.max(1, datasets.data.value.totalPages)
      : undefined,
  (pages) => {
    last.value = pages
  },
  { immediate: true, flush: 'sync' },
)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'dataset',
    label: t(`${area}.columns.dataset`),
    mobile: 'title',
  },
  { key: 'format', label: t(`${area}.columns.format`) },
  { key: 'state', label: t(`${area}.columns.state`) },
  { key: 'health', label: t(`${area}.columns.health`) },
])
const rows = computed(() =>
  items.value.map((item) => ({ ...item, dataset: item.id })),
)
const createTarget = computed(() =>
  collectionId.value
    ? `/catalog/datasets/new?collection=${encodeURIComponent(collectionId.value)}`
    : '/catalog/datasets/new',
)
</script>

<template>
  <ListPage :title="t(`${area}.title`)" :description="t(`${area}.description`)">
    <template #actions>
      <Button variant="primary" :href="createTarget">{{
        t(`${area}.new`)
      }}</Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
    <form
      class="flex flex-wrap items-end gap-3"
      @submit.prevent="url.set({ collection: text, page: 1 })"
    >
      <div class="w-72 max-w-full">
        <TextInput
          v-model="text"
          :label="t(`${area}.collectionFilter`)"
          :placeholder="t(`${area}.allCollections`)"
          class="font-mono"
        />
      </div>
      <Button type="submit">{{ t(`${area}.filter`) }}</Button>
    </form>
    <QueryState
      :loading="datasets.isPending.value || isPastTheEnd(datasets.data.value)"
      :error="datasets.error.value"
      @retry="datasets.refetch()"
    >
      <EmptyState v-if="!items.length">{{ t(`${area}.empty`) }}</EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="datasets.data.value?.totalPages ?? 1"
        :total="datasets.data.value?.total"
        :size-choices="pageSizes"
        :name="t(`${area}.title`)"
        :busy="datasets.isPlaceholderData.value"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="id"
          :caption="t(`${area}.title`)"
        >
          <template #cell-dataset="{ row }">
            <RouterLink
              :to="`/catalog/datasets/${encodeURIComponent(row.id)}`"
              class="font-semibold underline"
            >
              {{ labelIn(row.title, current) }}
            </RouterLink>
            <span
              class="text-caption text-ink-muted block break-all font-mono"
              >{{ row.id }}</span
            >
          </template>
          <template #cell-format="{ row }">
            <Tag tone="dark">{{ t(standardKeys[row.standard.name]) }}</Tag>
            <span class="text-caption text-ink-muted mt-1 block font-mono">{{
              row.mediaType
            }}</span>
          </template>
          <template #cell-state="{ row }">
            <span class="flex flex-wrap gap-1">
              <Tag :tone="natureTones[row.nature]">{{
                t(natureKeys[row.nature])
              }}</Tag>
              <Tag :tone="lifecycleTones[row.lifecycle]">{{
                t(lifecycleKeys[row.lifecycle])
              }}</Tag>
              <Tag v-if="row.closed" tone="warning">{{
                t(`${area}.closed`)
              }}</Tag>
            </span>
          </template>
          <template #cell-health="{ row }">
            <StatusIndicator :tone="healthTones[row.health]">
              {{ t(healthKeys[row.health]) }}
            </StatusIndicator>
          </template>
        </DataTable>
      </PagedList>
    </QueryState>
  </ListPage>
</template>
