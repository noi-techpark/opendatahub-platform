<script setup lang="ts">
import { StatusIndicator } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { StepStatus } from '../../composables/engine-types.ts'
import { stepStatusKeys, stepStatusTones } from './engine.ts'

defineProps<{ status: StepStatus }>()

const { t } = useMessages()
</script>

<template>
  <StatusIndicator
    :tone="stepStatusTones[status]"
    :strong="status === 'failed' || status === 'running'"
  >
    {{ t(stepStatusKeys[status]) }}
  </StatusIndicator>
</template>
