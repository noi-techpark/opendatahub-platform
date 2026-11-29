<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { Alert, Button, StatusIndicator, Tag } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../../composables/use-roles.ts'
import type {
  Binding,
  EffectiveFlow,
} from '../../../composables/engine-types.ts'
import { useRunFlow, useSaveBinding } from '../../../composables/use-engine.ts'
import { runLink } from '../engine.ts'
import RunStatus from '../RunStatus.vue'
import TestRunDialog from '../distributions/TestRunDialog.vue'
import DistributionPauseSwitch from '../pause/DistributionPauseSwitch.vue'
import ChangeFlowDialog from './ChangeFlowDialog.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import { bindingInputOf, paramsSummary } from './bindings.ts'
import {
  decidedByWords,
  heldByWords,
  idWords,
  scheduleText,
} from './binding-text.ts'
import { useTimes } from './times.ts'

const { can } = useRoles()
const { t } = useMessages()
const { when, relative } = useTimes()

function key(name: string) {
  return `backoffice.pipelines.effective.${name}` as MessageKey
}

const props = withDefaults(
  defineProps<{
    distributionId: string
    effective: EffectiveFlow
    override?: Binding
    // Until the own bindings are known, a missing one is not "none": saving would create a duplicate.
    overridesLoaded?: boolean
  }>(),
  { override: undefined, overridesLoaded: true },
)

const canOperate = computed(() => can('pipeline-operator'))
const canAuthor = computed(() => can('pipeline-author'))

const message = ref('')
const failure = ref('')
const disableFailure = ref('')
const disableDialog = ref<InstanceType<typeof ConfirmDialog>>()
const testDialog = ref<InstanceType<typeof TestRunDialog>>()
const changeDialog = ref<InstanceType<typeof ChangeFlowDialog>>()

const runFlow = useRunFlow()
const save = useSaveBinding()

function change(mode: 'schedule' | 'settings') {
  message.value = ''
  failure.value = ''
  changeDialog.value?.open({
    distributionId: props.distributionId,
    effective: props.effective,
    mode,
  })
}

function changed(text: string) {
  failure.value = ''
  message.value = text
}

async function runNow() {
  message.value = ''
  failure.value = ''
  try {
    await runFlow.mutateAsync({
      flow: props.effective.flow,
      distributionId: props.distributionId,
      force: Boolean(props.effective.pausedBy),
    })
    message.value = t(key('queued'), { flow: props.effective.flow })
  } catch (error) {
    failure.value = errorText(error, t)
  }
}

async function disable() {
  disableFailure.value = ''
  try {
    await save.mutateAsync({
      existing: props.override,
      binding: props.override
        ? bindingInputOf(props.override, { enabled: false })
        : {
            scope: 'distribution',
            flow: props.effective.flow,
            distributionId: props.distributionId,
            params: {},
            schedule: props.effective.schedule ?? null,
            enabled: false,
          },
    })
  } catch (error) {
    disableFailure.value = errorText(error, t)
    return
  }
  disableDialog.value?.close()
}

const sources = computed(() =>
  props.effective.bindingIds.map((bindingId) => ({
    id: bindingId,
    words: idWords(t, bindingId),
  })),
)
const headingId = computed(() => `flow-${props.effective.flow}`)
const params = computed(() => paramsSummary(props.effective.params))
const scriptList = computed(() =>
  Object.entries(props.effective.scriptRevisions ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  ),
)
</script>

<template>
  <article
    class="border-line rounded-control flex flex-col gap-3 border p-4"
    :aria-labelledby="headingId"
    :data-flow="effective.flow"
  >
    <header class="flex flex-wrap items-center gap-2">
      <h3 :id="headingId" class="text-body-lg font-mono font-bold">
        <RouterLink
          class="underline"
          :to="`/catalog/pipelines/flows/${encodeURIComponent(effective.flow)}`"
        >
          {{ effective.flow }}
        </RouterLink>
      </h3>
      <Tag v-if="effective.revision !== undefined" tone="outline">
        {{
          t(key(effective.pinned ? 'revisionPinned' : 'revisionActive'), {
            revision: effective.revision,
          })
        }}
      </Tag>
      <StatusIndicator v-else-if="effective.inactive" tone="warning">
        {{ t(key('inactive')) }}
      </StatusIndicator>
      <StatusIndicator v-else tone="danger">
        {{ t(key('noRevision')) }}
      </StatusIndicator>
      <StatusIndicator v-if="effective.pausedBy" tone="warning">
        {{ t(key('heldBy'), { by: heldByWords(t, effective.pausedBy) }) }}
      </StatusIndicator>
      <span class="ml-auto flex items-center gap-2">
        <span class="text-body-sm text-ink-muted" aria-hidden="true">
          {{ t(key('pauseHere')) }}
        </span>
        <DistributionPauseSwitch
          :distribution-id="distributionId"
          :effective="effective"
        />
      </span>
    </header>

    <Alert v-if="effective.inactive" tone="warning" data-testid="flow-inactive">
      {{ t(key('inactiveNote'), { flow: effective.flow }) }}
    </Alert>
    <Alert v-else-if="effective.error" tone="danger">
      {{ t(key('nothingRuns'), { error: effective.error }) }}
    </Alert>

    <dl class="text-body-sm grid gap-x-6 gap-y-2 md:grid-cols-[10rem_1fr]">
      <dt class="font-bold">{{ t(key('schedule')) }}</dt>
      <dd>{{ scheduleText(t, effective.schedule ?? null) }}</dd>
      <template v-if="effective.nextRunAt">
        <dt class="font-bold">{{ t(key('nextRun')) }}</dt>
        <dd>
          {{ when(effective.nextRunAt) }}
          <span class="text-ink-muted">
            ({{ relative(effective.nextRunAt)
            }}<template v-if="effective.pausedBy">{{
              t(key('heldByPause'))
            }}</template
            >)
          </span>
        </dd>
      </template>
      <dt class="font-bold">{{ t(key('lastRun')) }}</dt>
      <dd>
        <template v-if="effective.lastRun">
          <RunStatus :status="effective.lastRun.status" />
          <span v-if="effective.lastRun.finishedAt" class="ml-2">
            {{ when(effective.lastRun.finishedAt) }}
          </span>
          <RouterLink
            :to="runLink(effective.lastRun.id)"
            class="ml-2 underline"
            :aria-label="t(key('runDetailsOf'), { flow: effective.flow })"
          >
            {{ t(key('runDetails')) }}
          </RouterLink>
        </template>
        <span v-else class="text-ink-muted">
          {{ t('backoffice.pipelines.words.noRunYet') }}
        </span>
      </dd>
      <template v-if="scriptList.length">
        <dt class="font-bold">{{ t(key('scripts')) }}</dt>
        <dd>
          <ul class="text-caption" data-testid="script-revisions">
            <li v-for="[script, pinnedAt] in scriptList" :key="script">
              <RouterLink
                :to="`/catalog/pipelines/scripts/${encodeURIComponent(script)}`"
                class="font-mono underline"
              >
                {{ script }}
              </RouterLink>
              {{ t(key('scriptAt')) }}
              <span class="font-mono">r{{ pinnedAt }}</span>
            </li>
          </ul>
        </dd>
      </template>
      <dt class="font-bold">{{ t(key('settings')) }}</dt>
      <dd>
        <span v-if="!params.length" class="text-ink-muted">
          {{ t('backoffice.pipelines.words.none') }}
        </span>
        <ul v-else class="text-caption font-mono">
          <li v-for="item in params" :key="item.name">
            {{ item.name }}: {{ item.text }}
          </li>
        </ul>
      </dd>
      <template v-if="effective.winningBindingId">
        <dt class="font-bold">{{ t(key('decidedBy')) }}</dt>
        <dd data-testid="decided-by">
          <RouterLink
            class="underline"
            :to="`/catalog/pipelines/bindings/${encodeURIComponent(effective.winningBindingId)}`"
          >
            {{ idWords(t, effective.winningBindingId) }}
          </RouterLink>
          <span class="text-ink-muted">
            ({{ decidedByWords(t, effective.winningBindingId) }})
          </span>
        </dd>
      </template>
      <dt class="font-bold">{{ t(key('sources')) }}</dt>
      <dd>
        <ul class="flex flex-wrap gap-x-4">
          <li v-for="item in sources" :key="item.id">
            <RouterLink
              class="underline"
              :to="`/catalog/pipelines/bindings/${encodeURIComponent(item.id)}`"
            >
              {{ item.words }}
            </RouterLink>
          </li>
        </ul>
      </dd>
    </dl>

    <Alert v-if="message || failure" :tone="failure ? 'danger' : 'success'">
      {{ failure || message }}
    </Alert>

    <p
      v-if="canOperate && !overridesLoaded"
      class="text-body-sm text-ink-muted"
      role="status"
      data-testid="overrides-pending"
    >
      {{ t(key('overridesPending')) }}
    </p>
    <div v-if="canOperate" class="flex flex-wrap gap-2">
      <Button
        size="sm"
        :disabled="runFlow.isPending.value || Boolean(effective.error)"
        :aria-label="
          t(key('runNowOf'), {
            what: t(key(effective.pausedBy ? 'runDespite' : 'runNow')),
            flow: effective.flow,
          })
        "
        @click="runNow"
      >
        {{ t(key(effective.pausedBy ? 'runDespite' : 'runNow')) }}
      </Button>
      <Button
        v-if="canAuthor"
        size="sm"
        :disabled="effective.revision === undefined"
        :aria-label="t(key('testRunOf'), { flow: effective.flow })"
        @click="
          testDialog?.open({
            flow: effective.flow,
            distributionId,
            ...(effective.revision !== undefined
              ? { revision: effective.revision }
              : {}),
          })
        "
      >
        {{ t(key('testRun')) }}
      </Button>
      <Button
        size="sm"
        :disabled="!overridesLoaded"
        :aria-label="t(key('changeScheduleOf'), { flow: effective.flow })"
        @click="change('schedule')"
      >
        {{ t(key('changeSchedule')) }}
      </Button>
      <Button
        v-if="canAuthor"
        size="sm"
        :disabled="!overridesLoaded"
        :aria-label="t(key('changeSettingsOf'), { flow: effective.flow })"
        @click="change('settings')"
      >
        {{ t(key('changeSettings')) }}
      </Button>
      <Button
        v-if="canAuthor"
        size="sm"
        variant="danger"
        :disabled="!overridesLoaded"
        :aria-label="t(key('disableOf'), { flow: effective.flow })"
        @click="disableDialog?.open()"
      >
        {{ t(key('disable')) }}
      </Button>
    </div>

    <ChangeFlowDialog v-if="canOperate" ref="changeDialog" @saved="changed" />
    <TestRunDialog v-if="canAuthor" ref="testDialog" />
    <ConfirmDialog
      v-if="canAuthor"
      ref="disableDialog"
      :title="t(key('disableTitle'), { flow: effective.flow })"
      :description="t(key('disableDescription'))"
      :confirm-label="t(key('disable'))"
      :pending="save.isPending.value"
      :error="disableFailure"
      @confirm="disable"
    />
  </article>
</template>
