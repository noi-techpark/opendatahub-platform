<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import {
  Alert,
  Button,
  DataTable,
  StatusIndicator,
  Tag,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../../composables/use-roles.ts'
import type {
  Binding,
  EffectiveFlow,
} from '../../../composables/engine-types.ts'
import { useRunFlow } from '../../../composables/use-engine.ts'
import {
  lifecycleKeys,
  lifecycleTones,
  natureKeys,
  natureTones,
  standardKeys,
} from '../../../catalog/labels.ts'
import { labelIn } from '../../../catalog/text.ts'
import ChangeFlowDialog from '../bindings/ChangeFlowDialog.vue'
import { heldByWords, scheduleText } from '../bindings/binding-text.ts'
import { useTimes } from '../bindings/times.ts'
import { runLink } from '../engine.ts'
import RunStatus from '../RunStatus.vue'
import DistributionPauseSwitch from '../pause/DistributionPauseSwitch.vue'
import {
  decidedBy,
  heldBy,
  visibleFlows,
  type DistributionFilter,
  type DistributionRow,
} from './distributions.ts'
import type { TestRunTarget } from './TestRunDialog.vue'

const { can } = useRoles()
const { t } = useMessages()
const { when, relative } = useTimes()

function key(name: string) {
  return `backoffice.pipelines.engineDistributions.card.${name}` as MessageKey
}

const props = defineProps<{
  row: DistributionRow
  filter: DistributionFilter
  bindings: Binding[]
}>()
const emit = defineEmits<{ testRun: [target: TestRunTarget] }>()

const canOperate = computed(() => can('pipeline-operator'))
const canAuthor = computed(() => can('pipeline-author'))
const runFlow = useRunFlow()
const message = ref('')
const failure = ref('')
const changeDialog = ref<InstanceType<typeof ChangeFlowDialog>>()

const summary = computed(() => props.row.summary)
const flows = computed(() => visibleFlows(props.row, props.filter))
const headingId = computed(() => `distribution-${summary.value.id}`)
const emptyText = computed(() => {
  if (props.row.resolved?.lifecycle === 'retired') return t(key('retired'))
  return props.filter.flow
    ? t(key('flowDoesNotApply'), { flow: props.filter.flow })
    : t(key('noFlow'))
})

async function run(flow: string, held: boolean) {
  message.value = ''
  failure.value = ''
  try {
    await runFlow.mutateAsync({
      flow,
      distributionId: summary.value.id,
      force: held,
    })
    message.value = t(key('queued'), {
      flow,
      distribution: summary.value.id,
    })
  } catch (error) {
    failure.value = errorText(error, t)
  }
}

function change(item: EffectiveFlow, mode: 'schedule' | 'settings') {
  message.value = ''
  failure.value = ''
  changeDialog.value?.open({
    distributionId: summary.value.id,
    effective: item,
    mode,
  })
}

function changed(text: string) {
  failure.value = ''
  message.value = text
}

function testRun(flow: string, revision: number | undefined) {
  emit('testRun', {
    flow,
    distributionId: summary.value.id,
    ...(revision !== undefined ? { revision } : {}),
  })
}

const columns = computed<DataTableColumn[]>(() => [
  { key: 'flow', label: t(key('flow')), mobile: 'title' },
  { key: 'from', label: t(key('scheduleFrom')) },
  { key: 'schedule', label: t(key('schedule')) },
  { key: 'next', label: t(key('next')) },
  { key: 'last', label: t(key('last')) },
  { key: 'state', label: t(key('state')) },
  { key: 'pause', label: t(key('pause')) },
])
const tableRows = computed(() =>
  flows.value.map((item) => ({
    ...item,
    from: decidedBy(t, item, props.bindings),
    scheduleLabel: scheduleText(t, item.schedule ?? null),
    held: heldBy(item),
  })),
)
const errored = computed(() => flows.value.filter((item) => item.error))
</script>

<template>
  <article
    class="border-line rounded-control flex flex-col gap-3 border p-4"
    :aria-labelledby="headingId"
    :data-distribution="summary.id"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-1">
        <h2 :id="headingId" class="text-body-lg font-bold">
          <RouterLink
            class="underline"
            :to="`/catalog/distributions/${encodeURIComponent(summary.id)}`"
          >
            {{ labelIn(summary.title, 'en') }}
          </RouterLink>
        </h2>
        <p class="text-caption text-ink-muted break-all font-mono">
          {{ summary.id }}
        </p>
        <div class="flex flex-wrap gap-1">
          <Tag tone="dark">{{ t(standardKeys[summary.standard.name]) }}</Tag>
          <Tag :tone="natureTones[summary.nature]">
            {{ t(natureKeys[summary.nature]) }}
          </Tag>
          <Tag
            v-if="summary.lifecycle !== 'supported'"
            :tone="lifecycleTones[summary.lifecycle]"
          >
            {{ t(lifecycleKeys[summary.lifecycle]) }}
          </Tag>
        </div>
      </div>
    </header>

    <p
      v-if="row.state === 'pending'"
      class="text-body-sm text-ink-muted"
      role="status"
    >
      {{ t(key('resolving')) }}
    </p>
    <Alert
      v-else-if="row.state === 'error'"
      tone="danger"
      data-testid="resolution-error"
    >
      {{ t(key('resolveFailed'), { message: row.message ?? '' }) }}
    </Alert>
    <p v-else-if="!flows.length" class="text-body-sm text-ink-muted">
      {{ emptyText }}
    </p>
    <template v-else>
      <DataTable
        :columns="columns"
        :rows="tableRows"
        row-key="flow"
        :caption="t(key('caption'), { distribution: summary.id })"
        :actions-label="t('backoffice.pipelines.bindings.actions')"
        actions-class="w-64"
        min-width="min-w-[56rem]"
        dense
      >
        <template #cell-flow="{ row: item }">
          <span :data-flow="item.flow">
            <RouterLink
              class="font-mono font-bold underline"
              :to="`/catalog/pipelines/flows/${encodeURIComponent(item.flow)}`"
            >
              {{ item.flow }}
            </RouterLink>
            <span
              v-if="item.revision !== undefined"
              class="text-caption text-ink-muted block font-normal"
            >
              {{
                t(key(item.pinned ? 'revisionPinned' : 'revision'), {
                  revision: item.revision,
                })
              }}
            </span>
          </span>
        </template>
        <template #cell-from="{ row: item }">
          <RouterLink
            v-if="item.from"
            :to="`/catalog/pipelines/bindings/${encodeURIComponent(item.from.id)}`"
            class="underline"
          >
            {{ item.from.label }}
          </RouterLink>
        </template>
        <template #cell-schedule="{ row: item }">
          {{ item.scheduleLabel }}
        </template>
        <template #cell-next="{ row: item }">
          <span
            v-if="item.nextRunAt && !item.error"
            :title="when(item.nextRunAt)"
          >
            {{ relative(item.nextRunAt) }}
          </span>
          <span v-else class="text-ink-muted">
            {{ t('backoffice.pipelines.words.none') }}
          </span>
        </template>
        <template #cell-last="{ row: item }">
          <template v-if="item.lastRun">
            <RunStatus :status="item.lastRun.status" />
            <span
              v-if="item.lastRun.finishedAt"
              class="text-caption text-ink-muted block"
              :title="when(item.lastRun.finishedAt)"
            >
              {{ relative(item.lastRun.finishedAt) }}
            </span>
            <RouterLink
              :to="runLink(item.lastRun.id)"
              class="underline"
              :aria-label="
                t(key('lastDetails'), {
                  flow: item.flow,
                  distribution: summary.id,
                })
              "
            >
              {{ t('backoffice.pipelines.words.details') }}
            </RouterLink>
          </template>
          <span v-else class="text-ink-muted">
            {{ t('backoffice.pipelines.words.noRunYet') }}
          </span>
        </template>
        <template #cell-state="{ row: item }">
          <template v-if="item.pausedBy">
            <StatusIndicator tone="warning">{{
              t(key('held'))
            }}</StatusIndicator>
            <ul class="text-caption mt-1" data-testid="held-by">
              <li v-for="held in item.held" :key="held">
                <template v-if="held === 'global'">
                  {{ t(key('heldBy'), { by: heldByWords(t, held) }) }}
                </template>
                <RouterLink
                  v-else
                  :to="`/catalog/pipelines/bindings/${encodeURIComponent(held)}`"
                  class="underline"
                  :aria-label="t(key('heldBy'), { by: heldByWords(t, held) })"
                >
                  {{ t(key('heldBy'), { by: heldByWords(t, held) }) }}
                </RouterLink>
              </li>
            </ul>
          </template>
          <span v-else class="text-ink-muted">{{ t(key('active')) }}</span>
        </template>
        <template #cell-pause="{ row: item }">
          <DistributionPauseSwitch
            :distribution-id="summary.id"
            :effective="item"
          />
        </template>
        <template #actions="{ row: item }">
          <div class="flex flex-wrap gap-2">
            <Button
              v-if="canAuthor"
              size="xs"
              :disabled="item.revision === undefined"
              :aria-label="
                t(key('testRunOf'), {
                  flow: item.flow,
                  distribution: summary.id,
                })
              "
              @click="testRun(item.flow, item.revision)"
            >
              {{ t(key('testRun')) }}
            </Button>
            <Button
              v-if="canOperate"
              size="xs"
              :disabled="Boolean(item.error)"
              :aria-label="
                t(key('changeScheduleOf'), {
                  flow: item.flow,
                  distribution: summary.id,
                })
              "
              @click="change(item, 'schedule')"
            >
              {{ t(key('changeSchedule')) }}
            </Button>
            <Button
              v-if="canAuthor"
              size="xs"
              :disabled="Boolean(item.error)"
              :aria-label="
                t(key('changeSettingsOf'), {
                  flow: item.flow,
                  distribution: summary.id,
                })
              "
              @click="change(item, 'settings')"
            >
              {{ t(key('changeSettings')) }}
            </Button>
            <Button
              v-if="canOperate"
              size="xs"
              :disabled="runFlow.isPending.value || Boolean(item.error)"
              :aria-label="
                t(key(item.pausedBy ? 'runAnywayOf' : 'runOf'), {
                  flow: item.flow,
                  distribution: summary.id,
                })
              "
              @click="run(item.flow, Boolean(item.pausedBy))"
            >
              {{ t(key(item.pausedBy ? 'runAnyway' : 'run')) }}
            </Button>
          </div>
        </template>
      </DataTable>
      <Alert
        v-for="item in errored"
        :key="item.flow"
        tone="danger"
        :data-error="item.flow"
      >
        {{
          item.inactive
            ? t(key('inactive'), { flow: item.flow })
            : t(key('nothingRuns'), { error: item.error ?? '' })
        }}
      </Alert>
    </template>

    <Alert v-if="message || failure" :tone="failure ? 'danger' : 'success'">
      {{ failure || message }}
    </Alert>
    <ChangeFlowDialog v-if="canOperate" ref="changeDialog" @saved="changed" />
  </article>
</template>
