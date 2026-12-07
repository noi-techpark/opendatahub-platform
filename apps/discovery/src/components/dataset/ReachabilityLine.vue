<script setup lang="ts">
import { StatusIndicator } from 'opendatahub-vue-design'
import {
  elapsed,
  formatDuration,
  reachability,
  type Health,
  type PublicProbe,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { healthTones } from '../presentation.ts'

const props = defineProps<{
  health: Health
  probe?: PublicProbe
  unreachableSince?: string
}>()

const { t } = useMessages()
const { dateTime } = useContentLanguage()

function ago(at: string | undefined) {
  const passed = at ? elapsed(at) : undefined
  if (!passed) return ''
  if (passed.unit === 'now') return t('discovery.dataset.reachability.ago.now')
  return t(`discovery.dataset.reachability.ago.${passed.unit}`, {
    count: passed.amount,
  })
}

const text = computed(() => {
  const state = reachability(props.health, props.probe, props.unreachableSince)
  if (state.health === 'unknown') {
    return t('discovery.dataset.reachability.unknown')
  }
  const checked = t('discovery.dataset.reachability.checked', {
    ago: ago(state.checkedAt),
  })
  if (state.health === 'reachable') {
    return t('discovery.dataset.reachability.reachable', {
      latency: formatDuration(state.latencyMs ?? 0),
      ago: ago(state.checkedAt),
    })
  }
  const cause =
    state.cause && 'statusCode' in state.cause
      ? t('discovery.dataset.reachability.httpStatus', {
          status: state.cause.statusCode,
        })
      : state.cause?.error || t('discovery.dataset.reachability.noAnswer')
  const since = state.unreachableSince
    ? t('discovery.dataset.reachability.unreachableSince', {
        date: dateTime(state.unreachableSince),
      })
    : t('discovery.dataset.reachability.unreachable')
  return [since, cause, checked].join(' · ')
})
</script>

<template>
  <p class="text-body">
    <StatusIndicator :tone="healthTones[health]">{{ text }}</StatusIndicator>
  </p>
</template>
