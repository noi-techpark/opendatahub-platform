<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { loadFlow } from '../../../flowdoc/index.ts'
import { useRoles } from '../../../composables/use-roles.ts'
import { defaultFilter } from '../../../composables/engine-filters.ts'
import {
  useFlowRevision,
  useFlowRuns,
  useScripts,
  useStepTypes,
} from '../../../composables/use-engine.ts'
import { useRunView } from '../../../composables/use-run-view.ts'
import { Button, Tag } from '@odh/design-system'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import QueryState from '../../QueryState.vue'
import FlowCanvas from '../canvas/FlowCanvas.vue'
import NodeDetails from '../ndv/NodeDetails.vue'
import { elapsed, runLink, shortId } from '../engine.ts'
import {
  formatWhen,
  runStatusText,
  runStepsText,
  runTargetText,
  runTones,
  runTriggerText,
} from './run-text.ts'

const { can } = useRoles()
const { t } = useMessages()
const locale = useLocale()

const props = defineProps<{ flow: string }>()
const emit = defineEmits<{ debug: [runId: string] }>()

const runs = useFlowRuns(() => ({
  ...defaultFilter(),
  flow: props.flow,
  status: [],
  hideDismissed: false,
}))
const list = computed(
  () => runs.data.value?.pages.flatMap((page) => page.items) ?? [],
)
const stepTypes = useStepTypes()
const scriptList = useScripts()

const chosen = defineModel<string>('execution', { default: '' })
const selected = computed(() => chosen.value || list.value[0]?.id || '')
const view = useRunView(selected)
const run = computed(() => view.run.value)
const revision = useFlowRevision(
  () => run.value?.flow ?? '',
  () => run.value?.revision,
  () => run.value !== undefined,
)
const doc = computed(() =>
  revision.data.value ? loadFlow(revision.data.value.content) : undefined,
)
const details = ref('')
const selectedStep = ref('')

watch(selected, () => {
  details.value = ''
  selectedStep.value = ''
})
</script>

<template>
  <section
    :aria-label="t('backoffice.pipelines.flowEditor.executions.label')"
    class="flex min-h-0 min-w-0 flex-1"
    data-testid="executions"
  >
    <nav
      :aria-label="t('backoffice.pipelines.flowEditor.executions.runs')"
      class="border-line bg-surface flex w-80 shrink-0 flex-col overflow-y-auto border-r"
    >
      <QueryState
        :loading="runs.isPending.value"
        :error="runs.error.value"
        @retry="runs.refetch()"
      >
        <p v-if="!list.length" class="text-ink-muted text-body p-4">
          {{ t('backoffice.pipelines.flowEditor.executions.empty') }}
        </p>
        <ul
          v-else
          class="m-0 flex list-none flex-col p-0"
          data-testid="execution-list"
        >
          <li
            v-for="item in list"
            :key="item.id"
            :data-run="item.id"
            class="border-line border-b"
          >
            <button
              type="button"
              class="hover:bg-surface-muted flex w-full flex-col gap-1 px-3 py-2 text-left"
              :class="selected === item.id ? 'bg-surface-muted' : ''"
              :aria-pressed="selected === item.id"
              @click="chosen = item.id"
            >
              <span class="flex flex-wrap items-center gap-2">
                <span class="text-body font-mono font-bold">{{
                  shortId(item.id)
                }}</span>
                <Tag :tone="runTones[item.status]">{{
                  runStatusText(t, item.status)
                }}</Tag>
                <Tag v-if="item.mode === 'dry-run'" tone="outline">{{
                  t('backoffice.pipelines.runs.tags.dryRun')
                }}</Tag>
              </span>
              <span class="text-caption break-all font-mono">{{
                runTargetText(t, item)
              }}</span>
              <span class="text-ink-muted text-caption">
                {{ runTriggerText(t, item) }},
                {{ formatWhen(locale.current.value, item.queuedAt) }},
                {{ elapsed(item.startedAt, item.finishedAt) }},
                {{ runStepsText(t, item) }}
              </span>
            </button>
          </li>
        </ul>
      </QueryState>
    </nav>
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        v-if="run"
        class="border-line text-body flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2"
        data-testid="execution-header"
      >
        <span class="font-mono font-bold">{{ shortId(run.id) }}</span>
        <Tag :tone="runTones[run.status]">{{
          runStatusText(t, run.status)
        }}</Tag>
        <span class="text-ink-muted"
          >{{
            t('backoffice.pipelines.runs.table.revision', {
              revision: run.revision,
            })
          }}, {{ runTargetText(t, run) }}</span
        >
        <span class="ml-auto flex items-center gap-2">
          <RouterLink :to="runLink(run.id)">
            {{ t('backoffice.pipelines.flowEditor.executions.open')
            }}<span class="sr-only">
              {{
                t('backoffice.pipelines.flowEditor.executions.openSuffix')
              }}</span
            >
          </RouterLink>
          <Button
            v-if="can('pipeline-author')"
            variant="primary"
            size="sm"
            data-testid="debug-in-editor"
            @click="emit('debug', run.id)"
          >
            {{ t('backoffice.pipelines.flowEditor.executions.debug') }}
          </Button>
        </span>
      </div>
      <div class="min-h-0 flex-1 p-3">
        <FlowCanvas
          v-if="doc"
          readonly
          fill
          :flow="doc"
          :step-types="stepTypes.data.value ?? []"
          :statuses="view.statuses.value"
          :selected="selectedStep"
          :label="
            t('backoffice.pipelines.flowEditor.executions.canvas', {
              flow,
              revision: run?.revision ?? '',
            })
          "
          @select="selectedStep = $event"
          @open="details = $event"
        />
        <p v-else-if="run" class="text-ink-muted text-body" role="status">
          {{ t('backoffice.pipelines.flowEditor.executions.loadingGraph') }}
        </p>
        <p v-else class="text-ink-muted text-body p-4">
          {{ t('backoffice.pipelines.flowEditor.executions.select') }}
        </p>
      </div>
    </div>
    <NodeDetails
      v-if="details && doc && run"
      readonly
      :flow="doc"
      :flow-name="flow"
      :step-id="details"
      :step-types="stepTypes.data.value ?? []"
      :scripts="(scriptList.data.value ?? []).map((script) => script.name)"
      :run="run"
      :step-runs="view.stepRuns.value"
      :entries="view.stream.entries.value"
      :state="view.stream.state.value"
      :error="view.stream.error.value"
      :dropped="view.stream.dropped.value"
      :progress="view.stream.progress.value"
      :can-download="can('pipeline-operator')"
      :now="view.now.value"
      @select="details = $event"
      @close="details = ''"
    />
  </section>
</template>
