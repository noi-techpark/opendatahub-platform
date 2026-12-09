<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import {
  exampleDatasets,
  exampleRetirement,
} from '../../../dashboard/example-data.ts'
import type {
  ExampleDatasetId,
  ExampleDatasetStatus,
} from '../../../dashboard/example-data.ts'
import {
  formatAgo,
  formatCompact,
  formatCount,
  formatLongDate,
  formatTime,
} from '../../../format/intl.ts'
import StatusMark from './StatusMark.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()

const statusKeys = {
  upToDate: 'dashboard.sample.datasets.status.upToDate',
  late: 'dashboard.sample.datasets.status.late',
  retiring: 'dashboard.sample.datasets.status.retiring',
} as const satisfies Record<ExampleDatasetStatus, MessageKey>

const rowKeys = {
  parking: {
    name: 'dashboard.sample.datasetRows.parking.name',
    detail: 'dashboard.sample.datasetRows.parking.detail',
  },
  charging: {
    name: 'dashboard.sample.datasetRows.charging.name',
    detail: 'dashboard.sample.datasetRows.charging.detail',
  },
  gtfs: {
    name: 'dashboard.sample.datasetRows.gtfs.name',
    detail: 'dashboard.sample.datasetRows.gtfs.detail',
  },
  weather: {
    name: 'dashboard.sample.datasetRows.weather.name',
    detail: 'dashboard.sample.datasetRows.weather.detail',
  },
  eventsV1: {
    name: 'dashboard.sample.datasetRows.eventsV1.name',
    detail: 'dashboard.sample.datasetRows.eventsV1.detail',
  },
} as const satisfies Record<
  ExampleDatasetId,
  { name: MessageKey; detail: MessageKey }
>

type Updated = (typeof exampleDatasets)[number]['updated']

/** "1 min. ago", "yesterday", or "today, 04:10" for a day that has a time. */
function updatedText({ unit, value, ...rest }: Updated): string {
  const ago = formatAgo(lang.value, value, unit)
  return 'at' in rest
    ? t('dashboard.sample.datasets.todayAt', {
        day: ago,
        time: formatTime(lang.value, rest.at),
      })
    : ago
}

const rows = computed(() =>
  exampleDatasets.map(({ id, status, updated, calls }) => ({
    id,
    name: t(rowKeys[id].name),
    detail: t(rowKeys[id].detail),
    status,
    updated: updatedText(updated),
    calls: formatCompact(lang.value, calls),
  })),
)

const head = 'text-caption text-ink-subtle pb-1.5 pr-2 font-bold uppercase'
</script>

<template>
  <div class="datasets flex h-full flex-col gap-3 p-4 pt-3">
    <table class="text-body w-full">
      <caption class="sr-only">
        {{
          t('dashboard.sample.datasets.caption')
        }}
      </caption>
      <thead>
        <tr class="text-left">
          <th scope="col" :class="head">
            {{ t('dashboard.sample.datasets.columns.dataset') }}
          </th>
          <th scope="col" :class="head">
            {{ t('dashboard.sample.datasets.columns.status') }}
          </th>
          <th scope="col" :class="[head, 'updated']">
            {{ t('dashboard.sample.datasets.columns.updated') }}
          </th>
          <th scope="col" :class="[head, 'pr-0 text-right']">
            {{ t('dashboard.sample.datasets.columns.calls') }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="dataset in rows"
          :key="dataset.id"
          class="border-line border-t"
        >
          <th scope="row" class="py-2 pr-2 text-left font-bold">
            {{ dataset.name }}
            <span class="text-caption text-ink-subtle block font-normal">{{
              dataset.detail
            }}</span>
          </th>
          <td class="py-2 pr-2">
            <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
              <StatusMark
                :tone="dataset.status === 'upToDate' ? 'ok' : 'attention'"
              />
              {{ t(statusKeys[dataset.status]) }}
            </span>
          </td>
          <td class="updated text-ink-muted py-2 pr-2">
            {{ dataset.updated }}
          </td>
          <td class="text-ink-muted py-2 text-right tabular-nums">
            {{ dataset.calls }}
          </td>
        </tr>
      </tbody>
    </table>
    <Alert
      tone="warning"
      :title="
        t('dashboard.sample.datasets.notice.title', {
          date: formatLongDate(lang, exampleRetirement.date),
        })
      "
    >
      {{
        t('dashboard.sample.datasets.notice.body', {
          count: formatCount(lang, exampleRetirement.calls),
        })
      }}
    </Alert>
  </div>
</template>

<style scoped>
.datasets {
  container-type: inline-size;
}
@container (max-width: 30rem) {
  .updated {
    display: none;
  }
}
</style>
