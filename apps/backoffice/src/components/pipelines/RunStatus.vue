<script setup lang="ts">
import { StatusIndicator } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { FlowRunStatus } from '../../composables/engine-types.ts'
import { runStatusKeys, runStatusTones } from './engine.ts'

defineProps<{ status: FlowRunStatus }>()

const { t } = useMessages()
</script>

<template>
  <StatusIndicator
    :tone="runStatusTones[status]"
    :strong="status === 'failed' || status === 'running'"
  >
    {{ t(runStatusKeys[status]) }}
  </StatusIndicator>
</template>
