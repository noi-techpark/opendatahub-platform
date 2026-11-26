<script setup lang="ts">
import {
  Button,
  DataTable,
  EmptyState,
  StatusIndicator,
  Tag,
  TextInput,
  type DataTableColumn,
} from '@odh/design-system'
import { useUrlState } from '@odh/design-system/url-state/vue'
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
import LoadMore from '../../components/LoadMore.vue'
import QueryState from '../../components/QueryState.vue'
import { useAdminDistributions } from '../../composables/use-admin.ts'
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
const distributions = useAdminDistributions(datasetId)
const items = computed(
  () => distributions.data.value?.pages.flatMap((page) => page.items) ?? [],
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
      @submit.prevent="url.set({ dataset: text })"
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
      :loading="distributions.isPending.value"
      :error="distributions.error.value"
      @retry="distributions.refetch()"
    >
      <EmptyState v-if="!items.length">{{ t(`${area}.empty`) }}</EmptyState>
      <template v-else>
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
        <LoadMore
          :has-more="Boolean(distributions.hasNextPage.value)"
          :loading="distributions.isFetchingNextPage.value"
          @more="distributions.fetchNextPage()"
        />
      </template>
    </QueryState>
  </ListPage>
</template>
