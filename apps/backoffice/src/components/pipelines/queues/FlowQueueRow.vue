<script setup lang="ts">
import { Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { FlowQueue } from '../../../composables/engine-types.ts'
import {
  capShare,
  openRunsLink,
  queueStateKeys,
  queueStateTones,
} from './queues.ts'
import OptionalFigure from './OptionalFigure.vue'
import { useQueueFormat } from './use-queue-format.ts'

const props = defineProps<{ queue: FlowQueue }>()

const { t } = useMessages()
const { number, dateTime, seconds, age } = useQueueFormat()
const area = 'backoffice.pipelines.queues.flows'

const share = computed(() => capShare(props.queue))
const revisions = computed(() =>
  props.queue.revisions.map((revision) => `r${revision}`).join(', '),
)
const flowLink = computed(
  () => `/catalog/pipelines/flows/${encodeURIComponent(props.queue.flow)}`,
)
const cell = 'border-line border-t px-2 py-2.5 align-top first:pl-3'
</script>

<template>
  <tr :data-flow="queue.flow" :data-current="queue.current">
    <th scope="row" :class="cell" class="min-w-[14rem] font-normal">
      <RouterLink :to="flowLink" class="font-mono font-semibold underline">
        {{ queue.flow }}
      </RouterLink>
      <Tag v-if="!queue.current" tone="outline" class="ml-2">
        {{ t(`${area}.older`) }}
      </Tag>
      <span
        v-if="queue.description"
        class="text-caption text-ink-muted line-clamp-2 block"
      >
        {{ queue.description }}
      </span>
      <span v-if="!queue.current" class="text-caption text-ink-muted block">
        {{ t(`${area}.olderHint`, { revisions }) }}
      </span>
      <RouterLink
        :to="openRunsLink(queue.flow)"
        class="text-caption mt-0.5 inline-block underline"
        :aria-label="t(`${area}.openRunsAria`, { flow: queue.flow })"
      >
        {{ t(`${area}.openRuns`) }}
      </RouterLink>
    </th>
    <td :class="cell" class="whitespace-nowrap">
      <template v-if="queue.cap">
        {{
          t(`${area}.runningOf`, {
            running: number(queue.running),
            cap: number(queue.cap),
          })
        }}
        <span
          class="bg-surface-sunken mt-1 block h-1.5 w-16 overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <span
            class="block h-full"
            :class="share === 1 ? 'bg-warning' : 'bg-accent'"
            :style="{ width: `${(share ?? 0) * 100}%` }"
          ></span>
        </span>
      </template>
      <template v-else>
        {{ t(`${area}.noCap`, { running: number(queue.running) }) }}
      </template>
    </td>
    <td :class="[cell, { 'font-bold': queue.queued }]">
      {{ number(queue.queued) }}
    </td>
    <td :class="cell" class="whitespace-nowrap">
      <template v-if="queue.oldestQueuedAt">
        {{ age(queue.oldestQueuedSeconds ?? 0) }}
        <time
          :datetime="queue.oldestQueuedAt"
          class="text-caption text-ink-muted block"
        >
          {{ dateTime(queue.oldestQueuedAt) }}
        </time>
      </template>
      <span v-else class="text-ink-muted">
        {{ t(`${area}.nothingQueued`) }}
      </span>
    </td>
    <td :class="cell">
      <Tag :tone="queueStateTones[queue.state]">
        {{ t(queueStateKeys[queue.state]) }}
      </Tag>
    </td>
    <td :class="cell">{{ number(queue.endedLast15Minutes) }}</td>
    <td :class="cell">{{ number(queue.endedLastHour) }}</td>
    <td :class="[cell, { 'text-danger font-bold': queue.failedLastHour }]">
      {{ number(queue.failedLastHour) }}
    </td>
    <td :class="cell" class="whitespace-nowrap">
      <OptionalFigure
        :text="seconds(queue.averageWaitSeconds)"
        :none-label="t(`${area}.none`)"
      />
    </td>
    <td :class="cell" class="whitespace-nowrap">
      <OptionalFigure
        :text="seconds(queue.averageDurationSeconds)"
        :none-label="t(`${area}.none`)"
      />
    </td>
  </tr>
</template>
