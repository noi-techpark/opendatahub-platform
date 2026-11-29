<script setup lang="ts">
import { Button, Tag } from 'opendatahub-vue-design'
import { ExternalLink } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type {
  FlowRun,
  StepGraph,
  StepProgress,
  StepRun,
} from '../../composables/engine-types.ts'
import { stepProgress } from '../../composables/engine-progress.ts'
import StepStatus from './StepStatus.vue'
import { useRunFormat } from './use-run-format.ts'
import {
  canRetryStep,
  elapsed,
  itemRows,
  itemsSummary,
  progressLabel,
  progressPercent,
  runLink,
  shortId,
  stepOutline,
  stepRunOf,
  traceLink,
} from './engine.ts'

const props = defineProps<{
  run: FlowRun
  stepRuns: StepRun[]
  graph?: StepGraph
  progress: Record<string, StepProgress>
  selected: string
  canRetry: boolean
  canTest?: boolean
  now: number
  finallySteps?: ReadonlySet<string>
}>()
defineEmits<{
  select: [stepId: string]
  retry: [stepId: string]
  test: [stepId: string]
}>()

const { t } = useMessages()
const { dateTime } = useRunFormat()
const area = 'backoffice.pipelines.steps'

function afterText(after: { stepId: string; via?: string }[]) {
  const steps = after
    .map((from) => (from.via ? `${from.stepId} (${from.via})` : from.stepId))
    .join(', ')
  return t(`${area}.after`, { steps })
}

const rows = computed(() =>
  stepOutline(props.run.steps, props.graph, props.finallySteps).map((item) => {
    const first = stepRunOf(props.stepRuns, item.stepId)
    const entries = itemRows(props.stepRuns, item.stepId)
    // The attempts, reuse and error of a forEach step are those of its items, listed in the panel.
    const attempt = entries.length ? undefined : first
    const live = stepProgress(props.progress, item.stepId) ?? attempt?.progress
    return {
      ...item,
      attempt,
      first,
      items: entries.length ? itemsSummary(entries, t) : '',
      live: item.summary.status === 'running' ? live : undefined,
      trace:
        attempt?.spanId && !attempt.reusedFrom
          ? traceLink(props.run.traceId, attempt.spanId)
          : '',
      retry: props.canRetry && canRetryStep(item.summary, item.finally),
      test:
        Boolean(props.canTest) &&
        !item.finally &&
        ['succeeded', 'failed', 'cancelled', 'skipped'].includes(
          item.summary.status,
        ),
    }
  }),
)

const groups = computed(() => {
  const finals = rows.value.filter((row) => row.finally)
  return [
    {
      id: 'steps',
      title: '',
      rows: rows.value.filter((row) => !row.finally),
    },
    ...(finals.length
      ? [{ id: 'finally', title: t(`${area}.finallyHeading`), rows: finals }]
      : []),
  ]
})
</script>

<template>
  <section aria-labelledby="steps-heading" class="flex flex-col gap-3">
    <h2 id="steps-heading" class="text-title-sm">{{ t(`${area}.heading`) }}</h2>
    <p class="text-ink-muted text-body-sm">{{ t(`${area}.order`) }}</p>
    <template v-for="group in groups" :key="group.id">
      <template v-if="group.title">
        <h3 :id="`${group.id}-heading`" class="text-body-lg font-bold">
          {{ group.title }}
        </h3>
        <p class="text-ink-muted text-body-sm">
          {{ t(`${area}.finallyNote`) }}
        </p>
      </template>
      <ol
        class="flex flex-col gap-2"
        :aria-labelledby="group.title ? `${group.id}-heading` : 'steps-heading'"
      >
        <li
          v-for="row in group.rows"
          :key="row.stepId"
          :style="{ marginLeft: `${row.depth * 1.5}rem` }"
          class="bg-surface rounded-control flex flex-col gap-2 border p-3"
          :class="row.stepId === selected ? 'border-ink' : 'border-line'"
          :data-step="row.stepId"
        >
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              variant="link"
              class="font-mono font-bold"
              :aria-pressed="row.stepId === selected"
              :aria-label="t(`${area}.showDetails`, { id: row.stepId })"
              @click="$emit('select', row.stepId)"
            >
              {{ row.stepId }}
            </Button>
            <StepStatus :status="row.summary.status" />
            <span
              v-if="row.first"
              class="text-ink-muted text-caption font-mono"
            >
              {{ row.first.kind }} {{ row.first.uses
              }}<template v-if="row.first.scriptRevision"
                >@{{ row.first.scriptRevision }}</template
              >
            </span>
            <span
              v-if="row.items"
              class="text-ink-muted text-caption"
              data-testid="outline-items"
            >
              {{ row.items }}
            </span>
            <span
              v-if="
                !row.items && (row.summary.attempts || row.attempt?.reusedFrom)
              "
              class="text-ink-muted text-caption"
            >
              {{
                row.attempt && !row.attempt.reusedFrom
                  ? t(`${area}.attemptOf`, {
                      attempt: row.summary.attempts,
                      max: row.attempt.maxAttempts,
                    })
                  : t(`${area}.attempt`, { attempt: row.summary.attempts })
              }}
            </span>
            <span
              v-if="row.attempt?.startedAt"
              class="text-ink-muted text-caption"
            >
              {{ elapsed(row.attempt.startedAt, row.attempt.finishedAt, now) }}
            </span>
            <Tag v-if="row.attempt?.reusedFrom" tone="outline">
              {{ t(`${area}.reused`) }}
            </Tag>
            <RouterLink
              v-if="row.attempt?.reusedFrom"
              :to="runLink(row.attempt.reusedFrom.runId)"
              class="text-caption underline"
            >
              {{
                t(`${area}.fromRun`, {
                  id: shortId(row.attempt.reusedFrom.runId),
                })
              }}
            </RouterLink>
            <a
              v-if="row.trace"
              :href="row.trace"
              target="_blank"
              rel="noopener"
              class="text-caption inline-flex items-center gap-1 underline"
              :aria-label="t(`${area}.traceAria`, { id: row.stepId })"
            >
              {{ t(`${area}.trace`) }}
              <ExternalLink class="size-3" aria-hidden="true" />
            </a>
            <span v-if="row.retry || row.test" class="ml-auto flex gap-2">
              <Button
                v-if="row.retry"
                size="xs"
                :aria-label="
                  t('backoffice.pipelines.runs.detail.retryFromAria', {
                    id: row.stepId,
                  })
                "
                @click="$emit('retry', row.stepId)"
              >
                {{ t('backoffice.pipelines.runs.detail.retryFrom') }}
              </Button>
              <Button
                v-if="row.test"
                size="xs"
                :aria-label="
                  t('backoffice.pipelines.runs.detail.rerunDryAria', {
                    id: row.stepId,
                  })
                "
                @click="$emit('test', row.stepId)"
              >
                {{ t('backoffice.pipelines.runs.detail.rerunDry') }}
              </Button>
            </span>
          </div>
          <p v-if="row.after.length" class="text-ink-muted text-caption">
            {{ afterText(row.after) }}
          </p>
          <div v-if="row.live">
            <div
              role="progressbar"
              :aria-label="t(`${area}.progressAria`, { id: row.stepId })"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="progressPercent(row.live)"
              :aria-valuetext="progressLabel(row.live, t)"
              class="bg-surface-sunken h-2 w-full overflow-hidden rounded-full"
            >
              <div
                class="bg-accent h-full"
                :style="{ width: `${progressPercent(row.live) ?? 100}%` }"
              ></div>
            </div>
            <p class="text-ink-muted text-caption mt-1">
              {{ progressLabel(row.live, t) }}
            </p>
          </div>
          <p
            v-if="
              row.summary.status === 'waiting' && row.attempt?.nextAttemptAt
            "
            class="text-ink-muted text-caption"
          >
            {{
              t(`${area}.nextAttempt`, {
                at: dateTime(row.attempt.nextAttemptAt),
              })
            }}
          </p>
          <p v-if="row.attempt?.skipReason" class="text-ink-muted text-caption">
            {{ t(`${area}.skipped`, { reason: row.attempt.skipReason }) }}
          </p>
          <p
            v-if="row.attempt?.error"
            class="text-danger text-body-sm break-words"
          >
            {{ row.attempt.error.message }}
          </p>
        </li>
      </ol>
    </template>
  </section>
</template>
