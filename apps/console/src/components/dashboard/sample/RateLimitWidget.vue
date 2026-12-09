<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import { exampleRateLimit } from '../../../dashboard/example-data.ts'
import { formatCount, formatPercent } from '../../../format/intl.ts'
import FigureTile from './FigureTile.vue'

const { t } = useMessages()
const { lang } = useWidgetEnvironment()
</script>

<template>
  <FigureTile
    :value="formatPercent(lang, exampleRateLimit.fraction)"
    :meter="Math.round(exampleRateLimit.fraction * 100)"
    :meter-label="t('dashboard.sample.rateLimit.meter')"
  >
    {{
      t('dashboard.sample.rateLimit.used', {
        used: formatCount(lang, exampleRateLimit.used),
        limit: formatCount(lang, exampleRateLimit.limit),
      })
    }}
  </FigureTile>
</template>
