<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { computed } from 'vue'
import { localDate, localDateTime } from '../../core/changelog/index.ts'

const props = defineProps<{
  value: string | undefined
  lang: Locale
  /** Shows the time of day as well as the date. */
  withTime?: boolean
}>()

const shown = computed(() =>
  (props.withTime ? localDateTime : localDate)(props.value, props.lang),
)
</script>

<!-- The reader's local time, with the UTC time as the tooltip (plan decision 8). -->
<template>
  <time v-if="shown" :datetime="shown.iso" :title="shown.utc">{{
    shown.text
  }}</time>
</template>
