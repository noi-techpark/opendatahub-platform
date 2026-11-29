<script setup lang="ts">
import { EmptyState } from 'opendatahub-vue-design'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed, useId } from 'vue'
import { RouterLink } from 'vue-router'
import { useStepIO } from '../../composables/use-engine.ts'
import QueryState from '../QueryState.vue'
import StepValueView from './StepValueView.vue'
import { runLink, shortId } from './engine.ts'

const props = defineProps<{
  runId: string
  stepId: string
  // The entry of a forEach step; the panel shows that entry's attempt.
  item?: number
  canDownload: boolean
}>()

const { t } = useMessages()
const area = 'backoffice.pipelines.steps.io'
const id = useId()
const io = useStepIO(
  () => props.runId,
  () => props.stepId,
  true,
  () => props.item,
)
const sections = computed(
  () =>
    [
      {
        id: 'inputs',
        title: t(`${area}.inputs`),
        side: 'input',
        values: io.data.value?.inputs ?? {},
      },
      {
        id: 'outputs',
        title: t(`${area}.outputs`),
        side: 'output',
        values: io.data.value?.outputs ?? {},
      },
    ] as const,
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <QueryState
      :loading="io.isPending.value"
      :error="io.error.value"
      @retry="io.refetch()"
    >
      <template v-if="io.data.value">
        <I18nT
          v-if="io.data.value.reusedFrom"
          :keypath="`${area}.reused`"
          tag="p"
          class="text-ink-muted text-body-sm"
        >
          <template #run>
            <RouterLink
              :to="runLink(io.data.value.reusedFrom.runId)"
              class="underline"
            >
              {{
                t('backoffice.pipelines.runs.summary.runRef', {
                  id: shortId(io.data.value.reusedFrom.runId),
                })
              }}
            </RouterLink>
          </template>
        </I18nT>
        <p v-else class="text-ink-muted text-body-sm">
          {{
            io.data.value.item !== undefined
              ? t(`${area}.itemAttempt`, {
                  item: io.data.value.item,
                  attempt: io.data.value.attempt,
                })
              : t(`${area}.attemptOnly`, { attempt: io.data.value.attempt })
          }}
        </p>
        <section
          v-for="section in sections"
          :key="section.id"
          :aria-labelledby="`${id}-${section.id}`"
          class="flex flex-col gap-3"
        >
          <h3 :id="`${id}-${section.id}`" class="text-body-lg font-bold">
            {{ section.title }}
          </h3>
          <EmptyState v-if="!Object.keys(section.values).length">
            {{
              section.side === 'output'
                ? t(`${area}.noneYet`)
                : t(`${area}.none`)
            }}
          </EmptyState>
          <div
            v-for="(value, name) in section.values"
            :key="name"
            class="border-line rounded-control flex flex-col gap-1 border p-3"
          >
            <p class="text-body-sm font-bold">
              <span class="font-mono">{{ name }}</span>
              <span class="text-ink-muted ml-2 font-normal">{{
                value.type
              }}</span>
            </p>
            <StepValueView
              :name="String(name)"
              :value="value"
              :run-id="runId"
              :step-id="stepId"
              :side="section.side"
              :item="item"
              :can-download="canDownload"
            />
          </div>
        </section>
      </template>
    </QueryState>
  </div>
</template>
