<script setup lang="ts">
import { Search } from '@lucide/vue'
import { DataTable, TextInput, type DataTableColumn } from '@odh/design-system'
import {
  filterRows,
  schemaRows,
  type DistributionSchema,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{ schema: DistributionSchema }>()

const { t } = useMessages()
const { number } = useContentLanguage()
const query = ref('')

const rows = computed(() => schemaRows(props.schema.fields))
const shown = computed(() =>
  filterRows(rows.value, query.value).map((row) => ({
    ...row,
    distinct: number(row.distinctCount),
  })),
)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'path',
    label: t('discovery.distribution.schema.field'),
    class: 'w-[30%]',
    mobile: 'title',
  },
  {
    key: 'type',
    label: t('discovery.distribution.schema.type'),
    class: 'w-[12%]',
    mobile: 'meta',
  },
  {
    key: 'fillPercentage',
    label: t('discovery.distribution.schema.completeness'),
    class: 'w-[18%]',
    mobile: 'field',
  },
  {
    key: 'distinct',
    label: t('discovery.distribution.schema.distinct'),
    class: 'w-[12%]',
    mobile: 'meta',
  },
  {
    key: 'description',
    label: t('discovery.distribution.schema.description'),
    mobile: 'field',
  },
])
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <h2 class="text-kpi">{{ t('discovery.distribution.schema.title') }}</h2>
      <p class="text-body text-ink-muted">
        {{
          t('discovery.distribution.schema.intro', {
            count: number(schema.recordCount),
          })
        }}
      </p>
    </div>
    <div class="max-w-xl">
      <TextInput
        v-model="query"
        :label="t('discovery.distribution.schema.search')"
        hide-label
        size="lg"
        :placeholder="t('discovery.distribution.schema.searchPlaceholder')"
      >
        <template #leading><Search /></template>
      </TextInput>
    </div>
    <DataTable
      v-if="shown.length"
      :caption="t('discovery.distribution.schema.caption')"
      row-key="path"
      :columns="columns"
      :rows="shown"
    >
      <template #cell-path="{ row }">
        <span
          class="text-body-sm break-all font-mono"
          :style="{ paddingLeft: `${row.depth * 16}px` }"
        >
          {{ row.path }}
        </span>
      </template>
      <template #cell-type="{ value }">
        <span class="text-ink-muted">{{ value }}</span>
      </template>
      <template #cell-fillPercentage="{ row }">
        <span class="flex items-center gap-3">
          <span class="bg-line h-0.5 flex-1" aria-hidden="true">
            <span
              class="bg-accent block h-full"
              :style="{ width: `${row.fillPercentage}%` }"
            />
          </span>
          <span class="text-caption w-12 text-right">
            {{ Math.round(row.fillPercentage * 10) / 10 }}%
          </span>
        </span>
      </template>
      <template #cell-description="{ value }">
        <span class="text-ink-muted">{{ value }}</span>
      </template>
    </DataTable>
    <p v-else class="text-body text-ink-muted">
      {{ t('discovery.distribution.schema.none', { query }) }}
    </p>
  </div>
</template>
