<script setup lang="ts">
import { StatusIndicator, Tag } from 'opendatahub-vue-design'
import type { DistributionSummary } from '@opendatahub/catalog-ui'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { healthTones, lifecycleTones } from '../presentation.ts'

defineProps<{
  distribution: Pick<DistributionSummary, 'lifecycle' | 'health' | 'modified'>
}>()

const labels = useLabels()
const { date } = useContentLanguage()
</script>

<template>
  <div class="flex min-w-0 flex-col items-start gap-1">
    <Tag :tone="lifecycleTones[distribution.lifecycle]">
      {{ labels.lifecycle(distribution.lifecycle) }}
    </Tag>
    <StatusIndicator
      :tone="healthTones[distribution.health]"
      class="text-body-sm min-w-0 max-w-full"
    >
      <span class="block truncate">
        {{ labels.health(distribution.health)
        }}<span v-if="distribution.modified" class="text-ink-muted">
          · {{ date(distribution.modified) }}</span
        >
      </span>
    </StatusIndicator>
  </div>
</template>
