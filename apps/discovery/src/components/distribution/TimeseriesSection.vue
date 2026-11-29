<script setup lang="ts">
import { Search } from '@lucide/vue'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  Button,
  DataTable,
  TextInput,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import {
  groupTimeseries,
  type TimeseriesObservation,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { distributionUrl } from '../../views/distribution.url.ts'
import SeriesUrlActions from './SeriesUrlActions.vue'

const props = defineProps<{ series: TimeseriesObservation[] }>()

const preview = 8

const { t } = useMessages()
const { number } = useContentLanguage()

const url = useUrlState(distributionUrl, { router: useRouter() })
const query = url.model('q')
const all = ref(false)
const filtering = computed(() => query.value.trim() !== '')

const groups = computed(() => groupTimeseries(props.series))
const matching = computed(() => {
  const text = query.value.trim().toLowerCase()
  if (!text) return groups.value
  return groups.value.filter((entry) =>
    `${entry.name} ${entry.description}`.toLowerCase().includes(text),
  )
})
const shown = computed(() =>
  all.value || filtering.value
    ? matching.value
    : matching.value.slice(0, preview),
)

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.distribution.timeseries.name'),
    class: 'w-[44%]',
    mobile: 'title',
  },
  {
    key: 'unit',
    label: t('discovery.distribution.timeseries.unit'),
    class: 'w-[14%]',
    mobile: 'meta',
  },
  {
    key: 'type',
    label: t('discovery.distribution.timeseries.type'),
    class: 'w-[18%]',
    mobile: 'meta',
  },
  {
    key: 'every',
    label: t('discovery.distribution.timeseries.every'),
    mobile: 'field',
  },
])
</script>

<template>
  <section class="mt-10" aria-labelledby="timeseries">
    <h2 id="timeseries" class="text-kpi mb-1">
      {{ t('discovery.distribution.timeseries.title') }}
      <span class="text-heading text-ink-muted font-normal">{{
        number(groups.length)
      }}</span>
    </h2>
    <p class="text-body text-ink-muted mb-4">
      {{ t('discovery.distribution.timeseries.note') }}
    </p>
    <div v-if="groups.length > preview" class="mb-3 max-w-sm">
      <TextInput
        v-model="query"
        hide-label
        :label="t('discovery.distribution.timeseries.filter')"
        :placeholder="t('discovery.distribution.timeseries.filterPlaceholder')"
      >
        <template #leading>
          <Search />
        </template>
      </TextInput>
    </div>
    <DataTable
      :caption="t('discovery.distribution.timeseries.caption')"
      row-key="name"
      :columns="columns"
      :rows="shown"
      dense
      :actions-label="t('discovery.distribution.timeseries.actions')"
      actions-class="w-20"
    >
      <template #cell-name="{ row, value }">
        <span class="text-body-sm break-all font-mono">{{ value }}</span>
        <span
          v-if="row.description"
          class="text-caption text-ink-muted mt-0.5 block"
        >
          {{ row.description }}
        </span>
      </template>
      <template #cell-unit="{ value }">
        <span :class="value ? '' : 'text-ink-muted'">{{ value || '—' }}</span>
      </template>
      <template #cell-type="{ value }">
        <span class="text-ink-muted">{{ value }}</span>
      </template>
      <template #actions="{ row }">
        <SeriesUrlActions
          v-if="row.url"
          :url="String(row.url)"
          :name="String(row.name)"
        />
      </template>
      <template #empty>
        {{ t('discovery.distribution.timeseries.none', { query }) }}
      </template>
    </DataTable>
    <div v-if="!filtering && groups.length > preview" class="mt-3">
      <Button size="sm" @click="all = !all">
        {{
          all
            ? t('discovery.distribution.timeseries.showLess')
            : t('discovery.distribution.timeseries.showAll', {
                count: number(groups.length),
              })
        }}
      </Button>
    </div>
  </section>
</template>
