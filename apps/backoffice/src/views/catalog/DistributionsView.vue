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
import { useAdminDistributions } from '../../composables/use-admin.ts'
import { useShownPage } from '../../composables/use-paging.ts'
import { pageSizeOf } from '../paging.url.ts'
import { distributionsUrl } from './distributions.url.ts'

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.catalog.distributions'

const url = useUrlState(distributionsUrl, { router: useRouter() })
const datasetId = computed(() => url.state.value.dataset)
const text = ref(datasetId.value)
watch(datasetId, (applied) => {
  text.value = applied
})
const asked = computed(() => url.state.value.page)
const pageSize = computed(() => pageSizeOf(url.state.value))
const last = ref<number>()
const page = useShownPage({
  page: asked,
  last,
  identity: () => [datasetId.value, pageSize.value],
})
const distributions = useAdminDistributions(datasetId, page, pageSize)
const items = computed(() => distributions.data.value?.items ?? [])
watch(
  () =>
    distributions.data.value && !distributions.isPlaceholderData.value
      ? Math.max(1, distributions.data.value.totalPages)
      : undefined,
  (pages) => {
    last.value = pages
  },
  { immediate: true, flush: 'sync' },
)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'distribution',
    label: t(`${area}.columns.distribution`),
    mobile: 'title',
  },
  { key: 'format', label: t(`${area}.columns.format`) },
  { key: 'state', label: t(`${area}.columns.state`) },
  { key: 'health', label: t(`${area}.columns.health`) },
])
const rows = computed(() =>
  items.value.map((item) => ({ ...item, distribution: item.id })),
)
const createTarget = computed(() =>
  datasetId.value
    ? `/catalog/distributions/new?dataset=${encodeURIComponent(datasetId.value)}`
    : '/catalog/distributions/new',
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
      @submit.prevent="url.set({ dataset: text, page: 1 })"
    >
      <div class="w-72 max-w-full">
        <TextInput
          v-model="text"
          :label="t(`${area}.datasetFilter`)"
          :placeholder="t(`${area}.allDatasets`)"
          class="font-mono"
        />
      </div>
      <Button type="submit">{{ t(`${area}.filter`) }}</Button>
    </form>
    <QueryState
      :loading="
        distributions.isPending.value || isPastTheEnd(distributions.data.value)
      "
      :error="distributions.error.value"
      @retry="distributions.refetch()"
    >
      <EmptyState v-if="!items.length">{{ t(`${area}.empty`) }}</EmptyState>
      <PagedList
        v-else
        :page="page"
        :page-size="pageSize"
        :page-count="distributions.data.value?.totalPages ?? 1"
        :total="distributions.data.value?.total"
        :size-choices="pageSizes"
        :name="t(`${area}.title`)"
        :busy="distributions.isPlaceholderData.value"
        @update:page="url.set({ page: $event })"
        @update:page-size="url.set({ pagesize: String($event), page: 1 })"
      >
        <DataTable
          :columns="columns"
          :rows="rows"
          row-key="id"
          :caption="t(`${area}.title`)"
        >
          <template #cell-distribution="{ row }">
            <RouterLink
              :to="`/catalog/distributions/${encodeURIComponent(row.id)}`"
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
