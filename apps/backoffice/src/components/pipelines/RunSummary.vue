<script setup lang="ts">
import { Accordion, Panel, Tag } from 'opendatahub-vue-design'
import { ExternalLink } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { RouterLink } from 'vue-router'
import type { FlowRun } from '../../composables/engine-types.ts'
import ErrorDetails from './ErrorDetails.vue'
import RunStatus from './RunStatus.vue'
import {
  elapsed,
  runLink,
  runOutcomeText,
  runStatusKeys,
  runTargetOf,
  shortId,
  traceLink,
  triggerLabel,
} from './engine.ts'
import { useRunFormat } from './use-run-format.ts'

defineProps<{
  run: FlowRun
  // The run that retried this one, when there is one.
  retriedAs?: FlowRun | null
  finallySteps?: ReadonlySet<string>
}>()

const { t } = useMessages()
const { dateTime } = useRunFormat()
const area = 'backoffice.pipelines.runs.summary'
</script>

<template>
  <Panel :title="t(`${area}.heading`)">
    <dl
      class="[&_dt]:text-ink-muted [&_dt]:text-body-sm grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 [&_dt]:font-bold"
    >
      <div>
        <dt>{{ t(`${area}.status`) }}</dt>
        <dd class="mt-1 flex flex-wrap items-center gap-2">
          <RunStatus :status="run.status" />
          <Tag v-if="run.dismissed" tone="muted">
            {{ t('backoffice.pipelines.runs.tags.dismissed') }}
          </Tag>
          <Tag v-if="run.mode === 'dry-run'" tone="outline">
            {{ t('backoffice.pipelines.runs.tags.dryRun') }}
          </Tag>
        </dd>
      </div>
      <div>
        <dt>{{ t(`${area}.flow`) }}</dt>
        <dd class="font-mono">
          {{
            t(`${area}.flowRevision`, {
              flow: run.flow,
              revision: run.revision,
            })
          }}
          <span v-if="run.draft">{{ t(`${area}.draft`) }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(`${area}.target`) }}</dt>
        <dd class="break-all font-mono">
          <RouterLink
            v-if="runTargetOf(run, t).to"
            :to="runTargetOf(run, t).to"
            class="underline"
          >
            {{ runTargetOf(run, t).label }}
          </RouterLink>
          <template v-else>{{ runTargetOf(run, t).label }}</template>
        </dd>
      </div>
      <div>
        <dt>{{ t(`${area}.trigger`) }}</dt>
        <dd>
          {{ triggerLabel(run, t) }}
          <RouterLink
            v-if="run.triggeredBy"
            :to="runLink(run.triggeredBy)"
            class="underline"
          >
            {{ t(`${area}.triggeredBy`, { id: shortId(run.triggeredBy) }) }}
          </RouterLink>
        </dd>
      </div>
      <div>
        <dt>{{ t(`${area}.outcome`) }}</dt>
        <dd data-testid="run-outcome">
          {{ runOutcomeText(run, t, finallySteps).text }}
        </dd>
      </div>
      <div v-if="run.reuseFrom" data-testid="reuse-from">
        <dt>
          {{
            run.trigger === 'retry'
              ? t(`${area}.retryOf`)
              : t(`${area}.reusesOutputsOf`)
          }}
        </dt>
        <dd>
          <RouterLink :to="runLink(run.reuseFrom)" class="font-mono underline">
            {{ t(`${area}.runRef`, { id: shortId(run.reuseFrom) }) }}
          </RouterLink>
          <span class="text-caption text-ink-muted block">
            {{ t(`${area}.reuseNote`) }}
          </span>
        </dd>
      </div>
      <div v-if="run.rerunSteps?.length">
        <dt>{{ t(`${area}.rerunSteps`) }}</dt>
        <dd class="font-mono" data-testid="rerun-steps">
          {{ run.rerunSteps.join(', ') }}
        </dd>
      </div>
      <div v-if="retriedAs">
        <dt>{{ t(`${area}.retriedAs`) }}</dt>
        <dd data-testid="retried-as">
          <RouterLink :to="runLink(retriedAs.id)" class="font-mono underline">
            {{ t(`${area}.runRef`, { id: shortId(retriedAs.id) }) }}
          </RouterLink>
          {{
            t(`${area}.retriedAsStatus`, {
              status: t(runStatusKeys[retriedAs.status]).toLowerCase(),
            })
          }}
        </dd>
      </div>
      <div>
        <dt>{{ t(`${area}.queued`) }}</dt>
        <dd>{{ dateTime(run.queuedAt) }}</dd>
      </div>
      <div>
        <dt>{{ t(`${area}.started`) }}</dt>
        <dd>{{ dateTime(run.startedAt) || t(`${area}.notStarted`) }}</dd>
      </div>
      <div>
        <dt>
          {{ run.finishedAt ? t(`${area}.took`) : t(`${area}.runningFor`) }}
        </dt>
        <dd>
          {{
            elapsed(run.startedAt, run.finishedAt) || t(`${area}.notStarted`)
          }}
        </dd>
      </div>
      <div v-if="run.outputsExpireAt">
        <dt>{{ t(`${area}.outputsUntil`) }}</dt>
        <dd>{{ dateTime(run.outputsExpireAt) }}</dd>
      </div>
      <div v-if="run.cancelRequestedBy">
        <dt>{{ t(`${area}.cancelRequestedBy`) }}</dt>
        <dd>{{ run.cancelRequestedBy }}</dd>
      </div>
      <div v-if="run.dismissed">
        <dt>{{ t(`${area}.dismissed`) }}</dt>
        <dd>
          {{
            run.dismissReason
              ? t(`${area}.dismissedByReason`, {
                  user: run.dismissedBy ?? '',
                  at: dateTime(run.dismissedAt),
                  reason: run.dismissReason,
                })
              : t(`${area}.dismissedBy`, {
                  user: run.dismissedBy ?? '',
                  at: dateTime(run.dismissedAt),
                })
          }}
        </dd>
      </div>
      <div v-if="traceLink(run.traceId)">
        <dt>{{ t(`${area}.trace`) }}</dt>
        <dd>
          <a
            :href="traceLink(run.traceId)"
            class="inline-flex items-center gap-1 underline"
          >
            {{ t(`${area}.openTrace`) }}
            <ExternalLink class="size-3.5" aria-hidden="true" />
          </a>
        </dd>
      </div>
      <div class="sm:col-span-2 lg:col-span-3">
        <dt>{{ t(`${area}.runId`) }}</dt>
        <dd class="text-caption break-all font-mono">{{ run.id }}</dd>
      </div>
    </dl>
    <div v-if="run.error" class="mt-4">
      <ErrorDetails
        :error="run.error"
        :title="
          run.failedStep
            ? t(`${area}.failedAt`, { step: run.failedStep })
            : t(`${area}.failed`)
        "
      />
    </div>
    <Accordion
      v-if="Object.keys(run.params).length"
      variant="inline"
      class="mt-4"
      :items="[{ value: 'params', label: t(`${area}.params`) }]"
    >
      <template #params>
        <pre
          tabindex="0"
          class="border-line bg-surface-muted text-caption rounded-control overflow-x-auto border p-3 font-mono"
          >{{ JSON.stringify(run.params, null, 2) }}</pre>
      </template>
    </Accordion>
  </Panel>
</template>
