<script setup lang="ts">
import { Tag, type TagTone } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import type { StepStatus } from '../../../composables/engine-types.ts'

defineProps<{ status: StepStatus }>()

const { t } = useMessages()

const labels = {
  pending: 'backoffice.pipelines.status.step.pending',
  queued: 'backoffice.pipelines.status.step.queued',
  running: 'backoffice.pipelines.status.step.running',
  waiting: 'backoffice.pipelines.status.step.waiting',
  succeeded: 'backoffice.pipelines.status.step.succeeded',
  failed: 'backoffice.pipelines.status.step.failed',
  skipped: 'backoffice.pipelines.status.step.skipped',
  cancelled: 'backoffice.pipelines.status.step.cancelled',
} as const satisfies Record<StepStatus, MessageKey>

const tones: Record<StepStatus, TagTone> = {
  pending: 'muted',
  queued: 'muted',
  running: 'outline',
  waiting: 'warning',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'muted',
  cancelled: 'warning',
}
</script>

<template>
  <Tag :tone="tones[status]">{{ t(labels[status]) }}</Tag>
</template>
