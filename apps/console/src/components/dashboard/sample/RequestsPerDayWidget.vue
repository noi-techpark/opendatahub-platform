<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import { exampleDays, exampleTokens } from '../../../dashboard/example-data.ts'
import { formatCompact, formatCount } from '../../../format/intl.ts'
import LineChart from './LineChart.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()
</script>

<template>
  <div class="h-full p-4 pt-3">
    <LineChart
      :days="exampleDays"
      :series="exampleTokens"
      :lang="lang"
      :label="t('dashboard.sample.requestsPerDay.label')"
      :total-label="t('dashboard.sample.requestsPerDay.total')"
      :axis-value="(value) => formatCompact(lang, value * 1000)"
      :readout-value="(value) => formatCount(lang, Math.round(value * 1000))"
    />
  </div>
</template>
