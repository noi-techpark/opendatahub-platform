<script setup lang="ts">
import { Search } from '@lucide/vue'
import {
  Button,
  DataTable,
  EmptyState,
  TextInput,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import ListPage from '../../components/ListPage.vue'
import QueryState from '../../components/QueryState.vue'
import UrlOverflow from '../../components/UrlOverflow.vue'
import { useProviders } from '../../composables/use-catalog.ts'
import { providersUrl } from './providers.url.ts'

const { t } = useMessages()
const area = 'backoffice.catalog.providers'
const url = useUrlState(providersUrl, { router: useRouter() })
const providers = useProviders()

const query = computed({
  get: () => url.state.value.q,
  set: (q: string) => url.set({ q }),
})
const all = computed(() => providers.data.value ?? [])
const shown = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return needle
    ? all.value.filter((provider) =>
        provider.name.toLowerCase().includes(needle),
      )
    : all.value
})

const columns = computed<DataTableColumn[]>(() => [
  { key: 'name', label: t(`${area}.columns.name`), mobile: 'title' },
  {
    key: 'distributionCount',
    label: t(`${area}.columns.distributions`),
    class: 'w-32 text-right',
  },
  {
    key: 'datasetCount',
    label: t(`${area}.columns.datasets`),
    class: 'w-32 text-right',
  },
])
</script>

<template>
  <ListPage
    :title="t(`${area}.title`)"
    :description="t(`${area}.description`)"
    :count="all.length || undefined"
  >
    <template #actions>
      <Button variant="primary" href="/catalog/providers/new">
        {{ t(`${area}.new`) }}
      </Button>
    </template>
    <UrlOverflow :overflow="url.overflow.value" />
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
    <QueryState
      :loading="providers.isPending.value"
      :error="providers.error.value"
      @retry="providers.refetch()"
    >
      <EmptyState v-if="!all.length">{{ t(`${area}.empty`) }}</EmptyState>
      <EmptyState v-else-if="!shown.length">
        {{ t(`${area}.noMatch`, { query: query.trim() }) }}
      </EmptyState>
      <DataTable
        v-else
        :columns="columns"
        :rows="shown"
        row-key="id"
        :caption="t(`${area}.title`)"
      >
        <template #cell-name="{ row }">
          <RouterLink
            :to="`/catalog/providers/${encodeURIComponent(row.id)}`"
            class="font-semibold underline"
          >
            {{ row.name }}
          </RouterLink>
          <span class="text-caption text-ink-muted block break-all font-mono">
            {{ row.id }}
          </span>
        </template>
      </DataTable>
    </QueryState>
  </ListPage>
</template>
