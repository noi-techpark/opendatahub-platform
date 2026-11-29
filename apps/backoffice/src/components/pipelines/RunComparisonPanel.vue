<script setup lang="ts">
import { EmptyState } from 'opendatahub-vue-design'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { OutputChange } from '../../composables/engine-types.ts'
import { useRunComparison } from '../../composables/use-engine.ts'
import QueryState from '../QueryState.vue'
import StepStatus from './StepStatus.vue'
import { runLink, shortId, stepStatusKeys } from './engine.ts'
import { useRunFormat } from './use-run-format.ts'

const props = defineProps<{ runId: string; stepId: string }>()

const { t } = useMessages()
const { bytes } = useRunFormat()
const area = 'backoffice.pipelines.steps.compare'
const comparison = useRunComparison(() => props.runId, true)

const steps = computed(() => {
  const all = comparison.data.value?.steps ?? []
  return [...all].sort(
    (a, b) =>
      Number(b.stepId === props.stepId) - Number(a.stepId === props.stepId),
  )
})

function summary(change: OutputChange) {
  if (!change.before || !change.after) return ''
  const unknown = t(`${area}.unknownLines`)
  return t(`${area}.sizes`, {
    beforeSize: bytes(change.before.size),
    beforeLines: change.before.lines ?? unknown,
    afterSize: bytes(change.after.size),
    afterLines: change.after.lines ?? unknown,
  })
}
</script>

<template>
  <QueryState
    :loading="comparison.isPending.value"
    :error="comparison.error.value"
    @retry="comparison.refetch()"
  >
    <EmptyState v-if="!comparison.data.value">
      {{ t(`${area}.empty`) }}
    </EmptyState>
    <div v-else class="flex flex-col gap-4">
      <I18nT
        :keypath="`${area}.against`"
        tag="p"
        class="text-ink-muted text-body-sm"
      >
        <template #run>
          <RouterLink
            :to="runLink(comparison.data.value.againstRunId)"
            class="font-mono underline"
          >
            {{ shortId(comparison.data.value.againstRunId) }}
          </RouterLink>
        </template>
      </I18nT>
      <section
        v-for="step in steps"
        :key="step.stepId"
        class="rounded-control flex flex-col gap-2 border p-3"
        :class="step.stepId === stepId ? 'border-ink' : 'border-line'"
      >
        <h3 class="flex flex-wrap items-center gap-2 font-bold">
          <span class="font-mono">{{ step.stepId }}</span>
          <StepStatus v-if="step.status" :status="step.status" />
          <span
            v-if="step.againstStatus"
            class="text-ink-muted text-body-sm font-normal"
          >
            {{
              t(`${area}.was`, {
                status: t(stepStatusKeys[step.againstStatus]).toLowerCase(),
              })
            }}
          </span>
        </h3>
        <p v-if="!step.outputs.length" class="text-ink-muted text-body-sm">
          {{ t(`${area}.noOutputs`) }}
        </p>
        <ul class="text-body-sm flex flex-col gap-2">
          <li v-for="change in step.outputs" :key="change.name">
            <span class="font-mono">{{ change.name }}</span>
            <span
              class="ml-2"
              :class="change.change === 'same' ? 'text-ink-muted' : 'font-bold'"
            >
              {{ t(`${area}.${change.change}`) }}
            </span>
            <span v-if="summary(change)" class="text-ink-muted ml-2">
              {{ summary(change) }}
            </span>
            <ul v-if="change.patch?.length" class="text-caption mt-1 font-mono">
              <li
                v-for="(op, index) in change.patch"
                :key="index"
                class="break-all"
              >
                {{ op.op }} {{ op.path
                }}<template v-if="'value' in op">
                  = {{ JSON.stringify(op.value) }}</template
                >
              </li>
            </ul>
          </li>
        </ul>
      </section>
    </div>
  </QueryState>
</template>
