<script setup lang="ts">
import { Button, StatusIndicator, Tag } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../../composables/use-roles.ts'
import type { Binding, Flow } from '../../../composables/engine-types.ts'
import { useFlow } from '../../../composables/use-engine.ts'
import { useLastRun } from '../../../composables/use-pipelines.ts'
import { useTimes } from '../bindings/times.ts'
import { runLink } from '../engine.ts'
import RunStatus from '../RunStatus.vue'
import FlowPauseSwitch from '../pause/FlowPauseSwitch.vue'
import RunFlowDialog from './RunFlowDialog.vue'
import { triggerSummary, visibleLines } from './trigger.ts'

const { can } = useRoles()
const { t } = useMessages()
const { when, relative } = useTimes()

function key(name: string) {
  return `backoffice.pipelines.flows.item.${name}` as MessageKey
}

const props = defineProps<{
  flow: Flow
  bindings: Binding[]
  // Distributions the flow's bindings reach.
  distributions: number
}>()
const emit = defineEmits<{ started: [message: string] }>()

const canOperate = computed(() => can('pipeline-operator'))
const canAuthor = computed(() => can('pipeline-author'))
const detail = useFlow(() => props.flow.name)
const last = useLastRun(() => props.flow.name)
const runDialog = ref<InstanceType<typeof RunFlowDialog>>()

const afterRun = computed(
  () =>
    detail.data.value?.active.definition?.on?.flatMap(
      (trigger) => trigger.afterRun.flows,
    ) ?? [],
)
const summary = computed(() =>
  triggerSummary(t, props.flow, props.bindings, afterRun.value),
)
const lines = computed(() => visibleLines(summary.value))
const headingId = computed(() => `flow-${props.flow.name}`)
const href = computed(
  () => `/catalog/pipelines/flows/${encodeURIComponent(props.flow.name)}`,
)
const lastAt = computed(() => {
  const run = last.data.value
  return run ? (run.finishedAt ?? run.startedAt ?? run.queuedAt) : ''
})
const distributionsLink = computed(() => ({
  path: '/catalog/pipelines/distributions',
  query: { flow: props.flow.name },
}))
const triggerLink = computed(() => ({
  path: '/catalog/pipelines/bindings',
  query: { flow: props.flow.name },
}))
</script>

<template>
  <article
    class="border-line rounded-control flex flex-col gap-3 border p-4"
    :aria-labelledby="headingId"
    :data-flow="flow.name"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex flex-wrap items-center gap-2">
          <h2 :id="headingId" class="text-body-lg font-mono font-bold">
            <RouterLink class="underline" :to="href">{{
              flow.name
            }}</RouterLink>
          </h2>
          <Tag tone="outline">{{ t(key(`target.${flow.target}`)) }}</Tag>
          <StatusIndicator
            v-if="flow.activeRevision === undefined"
            tone="warning"
          >
            {{ t(key('inactive')) }}
          </StatusIndicator>
          <Tag
            v-else-if="flow.latestRevision > flow.activeRevision"
            tone="warning"
          >
            {{ t(key('storedNotActive'), { revision: flow.latestRevision }) }}
          </Tag>
        </div>
        <p v-if="flow.description" class="text-body-sm text-ink-muted">
          {{ flow.description }}
        </p>
        <p
          v-if="flow.activeRevision === undefined"
          class="text-body-sm font-bold"
          data-testid="inactive-note"
        >
          {{ t(key('inactiveNote')) }}
          <RouterLink :to="href" class="underline">
            {{ t(key(canAuthor ? 'openToActivate' : 'openIt')) }}
            <span class="sr-only">({{ flow.name }})</span>
          </RouterLink>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <FlowPauseSwitch :flow="flow.name" :bindings="bindings" />
        <Button
          v-if="canOperate"
          size="sm"
          :disabled="flow.activeRevision === undefined"
          :aria-label="t(key('runOf'), { flow: flow.name })"
          @click="runDialog?.open()"
        >
          {{ t(key('run')) }}
        </Button>
        <Button
          size="sm"
          :href="href"
          :aria-label="t(key('openOf'), { flow: flow.name })"
        >
          {{ t(key('open')) }}
        </Button>
      </div>
    </header>

    <dl class="text-body-sm grid gap-x-8 gap-y-3 md:grid-cols-2">
      <div>
        <dt class="font-bold">{{ t(key('runs')) }}</dt>
        <dd>
          <ul class="flex flex-col">
            <li v-for="line in lines.shown" :key="line">{{ line }}</li>
            <li v-if="lines.hidden" class="text-ink-muted">
              {{ t(key('more'), { count: lines.hidden }) }}
            </li>
          </ul>
          <span v-if="summary.nextAt" class="text-ink-muted block">
            {{ t(key('nextRun'), { when: relative(summary.nextAt) }) }}
          </span>
          <span class="flex flex-wrap gap-x-4">
            <RouterLink :to="triggerLink" class="text-body-sm underline">
              {{ t(key(canAuthor ? 'editTrigger' : 'showTrigger')) }}
              <span class="sr-only">{{
                t(key('of'), { flow: flow.name })
              }}</span>
            </RouterLink>
            <RouterLink
              v-if="flow.target === 'distribution'"
              :to="distributionsLink"
              class="text-body-sm underline"
              data-testid="flow-distributions"
            >
              {{ t(key('distributions'), { count: distributions }) }}
              <span class="sr-only">
                {{ t(key('thatRun'), { flow: flow.name }) }}
              </span>
            </RouterLink>
          </span>
        </dd>
      </div>
      <div>
        <dt class="font-bold">{{ t(key('lastRun')) }}</dt>
        <dd>
          <template v-if="last.data.value">
            <span class="inline-flex flex-wrap items-center gap-2">
              <RunStatus :status="last.data.value.status" />
              <span :title="when(lastAt)">{{ relative(lastAt) }}</span>
              <RouterLink
                :to="runLink(last.data.value.id)"
                class="underline"
                :aria-label="t(key('lastDetails'), { flow: flow.name })"
              >
                {{ t('backoffice.pipelines.words.details') }}
              </RouterLink>
            </span>
          </template>
          <span v-else-if="last.isPending.value" class="text-ink-muted">
            {{ t('common.loading') }}
          </span>
          <span v-else class="text-ink-muted">
            {{ t('backoffice.pipelines.words.noRunYet') }}
          </span>
        </dd>
      </div>
    </dl>

    <RunFlowDialog
      v-if="canOperate"
      ref="runDialog"
      :flow="flow"
      @started="emit('started', $event)"
    />
  </article>
</template>
