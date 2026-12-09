<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import {
  exampleSuccess,
  exampleTrends,
} from '../../../dashboard/example-data.ts'
import { formatCount, formatPercent } from '../../../format/intl.ts'
import FigureTile from './FigureTile.vue'
import StatusMark from './StatusMark.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()
</script>

<template>
  <FigureTile
    :value="formatPercent(lang, exampleSuccess.rate)"
    :trend="exampleTrends.success"
  >
    <StatusMark tone="ok" />
    {{
      t('dashboard.sample.success.errors', {
        count: formatCount(lang, exampleSuccess.errors),
        status: exampleSuccess.mostly,
      })
    }}
  </FigureTile>
</template>
