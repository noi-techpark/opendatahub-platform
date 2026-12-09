<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import {
  exampleDatasetCount,
  exampleTrends,
} from '../../../dashboard/example-data.ts'
import { formatCount } from '../../../format/intl.ts'
import FigureTile from './FigureTile.vue'
import StatusMark from './StatusMark.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()
</script>

<template>
  <FigureTile
    :value="formatCount(lang, exampleDatasetCount.total)"
    :trend="exampleTrends.datasets"
  >
    <StatusMark tone="attention" />
    {{
      t('dashboard.sample.datasetsCount.retiring', {
        count: exampleDatasetCount.retiring,
      })
    }}
  </FigureTile>
</template>
