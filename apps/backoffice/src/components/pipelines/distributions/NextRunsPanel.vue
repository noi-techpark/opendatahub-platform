<script setup lang="ts">
import { Panel, StatusIndicator } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useBindings, useFlows } from '../../../composables/use-engine.ts'
import QueryState from '../../QueryState.vue'
import { useTimes } from '../bindings/times.ts'
import { upcomingRuns } from './distributions.ts'

const props = withDefaults(defineProps<{ flow?: string; count?: number }>(), {
  flow: '',
  count: 6,
})

const { t } = useMessages()
const { when, relative } = useTimes()
const bindings = useBindings(() => (props.flow ? { flow: props.flow } : {}))
const flows = useFlows()
const runs = computed(() =>
  upcomingRuns(
    t,
    bindings.data.value ?? [],
    flows.data.value ?? [],
    props.count,
  ),
)
</script>

<template>
  <Panel
    :title="
      flow
        ? t('backoffice.pipelines.engineDistributions.nextRunsOf', { flow })
        : t('backoffice.pipelines.engineDistributions.nextRuns')
    "
    data-testid="next-runs"
  >
    <QueryState
      :loading="bindings.isPending.value"
      :error="bindings.error.value"
      @retry="bindings.refetch()"
    >
      <p v-if="!runs.length" class="text-body-sm text-ink-muted">
        {{ t('backoffice.pipelines.engineDistributions.nothingScheduled') }}
      </p>
      <ol v-else class="text-body-sm grid gap-x-8 gap-y-1 md:grid-cols-2">
        <li
          v-for="run in runs"
          :key="run.key"
          class="flex flex-wrap items-baseline gap-x-2"
        >
          <time
            :datetime="run.at"
            :title="when(run.at)"
            class="w-20 shrink-0 font-bold"
          >
            {{ relative(run.at) }}
          </time>
          <span class="font-mono font-bold">{{ run.flow }}</span>
          <span class="text-ink-muted">
            {{ t('backoffice.pipelines.engineDistributions.for') }}
          </span>
          <RouterLink
            :to="`/catalog/pipelines/bindings/${encodeURIComponent(run.bindingId)}`"
            class="break-all underline"
          >
            {{ run.applies }}
          </RouterLink>
          <StatusIndicator v-if="run.paused" tone="warning">
            {{ t('backoffice.pipelines.engineDistributions.heldByPause') }}
          </StatusIndicator>
        </li>
      </ol>
    </QueryState>
  </Panel>
</template>
