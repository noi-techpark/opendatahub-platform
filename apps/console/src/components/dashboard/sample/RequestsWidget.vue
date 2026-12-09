<script setup lang="ts">
import { ArrowUp } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import {
  exampleRequestsChange,
  exampleRequestTotal,
  exampleTrends,
} from '../../../dashboard/example-data.ts'
import { formatCompact, formatPercent } from '../../../format/intl.ts'
import FigureTile from './FigureTile.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()
</script>

<template>
  <FigureTile
    :value="formatCompact(lang, exampleRequestTotal)"
    :trend="exampleTrends.requests"
  >
    <span class="text-success inline-flex items-center font-bold">
      <ArrowUp class="size-3.5" aria-hidden="true" />
      <span class="sr-only">{{ t('dashboard.sample.requests.up') }}</span>
      {{ formatPercent(lang, exampleRequestsChange) }}
    </span>
    {{ t('dashboard.sample.requests.since') }}
  </FigureTile>
</template>
