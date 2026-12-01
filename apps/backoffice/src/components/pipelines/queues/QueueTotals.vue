<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { EngineQueues } from '../../../composables/engine-types.ts'
import { useQueueFormat } from './use-queue-format.ts'

const props = defineProps<{ queues: EngineQueues }>()

const { t } = useMessages()
const { number, dateTime, clock, age } = useQueueFormat()
const area = 'backoffice.pipelines.queues.totals'

const totals = computed(() => props.queues.totals)
</script>

<template>
  <section
    :aria-label="t(`${area}.label`)"
    class="border-line rounded-control bg-surface border px-4 py-3"
  >
    <dl class="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">{{ t(`${area}.running`) }}</dt>
        <dd>
          <span class="text-kpi block">{{ number(totals.running) }}</span>
          <!-- Flows without a cap add nothing to the capacity, so running can exceed it: a
               separate figure, not "of". -->
          <span
            v-if="totals.capacity"
            class="text-caption text-ink-muted block"
          >
            {{ t(`${area}.caps`, { capacity: number(totals.capacity) }) }}
          </span>
        </dd>
      </div>
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">{{ t(`${area}.queued`) }}</dt>
        <dd class="text-kpi">{{ number(totals.queued) }}</dd>
      </div>
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">{{ t(`${area}.oldest`) }}</dt>
        <dd v-if="totals.oldestQueuedAt">
          <span class="text-kpi block">
            {{ age(totals.oldestQueuedSeconds ?? 0) }}
          </span>
          <time
            :datetime="totals.oldestQueuedAt"
            class="text-caption text-ink-muted block"
          >
            {{ dateTime(totals.oldestQueuedAt) }}
          </time>
        </dd>
        <dd v-else class="text-kpi text-ink-muted">
          {{ t(`${area}.nothingQueued`) }}
        </dd>
      </div>
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">{{ t(`${area}.ended`) }}</dt>
        <dd class="text-kpi">{{ number(totals.endedLastHour) }}</dd>
      </div>
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">{{ t(`${area}.failed`) }}</dt>
        <dd class="text-kpi" :class="{ 'text-danger': totals.failedLastHour }">
          {{ number(totals.failedLastHour) }}
        </dd>
      </div>
      <div class="flex flex-col-reverse">
        <dt class="text-body-sm text-ink-muted">
          {{ t(`${area}.generated`) }}
        </dt>
        <dd class="text-ui font-semibold">
          <time :datetime="queues.generatedAt">
            {{ clock(queues.generatedAt) }}
          </time>
        </dd>
      </div>
    </dl>
  </section>
</template>
