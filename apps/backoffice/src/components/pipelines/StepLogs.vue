<script setup lang="ts">
import { Toggle } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, ref, watch } from 'vue'
import type { LogEntry, LogLevel } from '../../composables/engine-types.ts'
import type { StreamState } from '../../composables/use-run-stream.ts'
import SelectField from '../form/SelectField.vue'
import { filterLogs, logLevels, logTime, streamLabel } from './engine.ts'

const props = defineProps<{
  entries: LogEntry[]
  state: StreamState
  error: string
  dropped: number
  stepId: string
  // The entry of a forEach step; its logs are shown first.
  item?: number
}>()

const { t } = useMessages()
const area = 'backoffice.pipelines.steps.logs'
const scope = ref<'item' | 'step' | 'all'>(
  props.item === undefined ? 'step' : 'item',
)
const level = ref<LogLevel>('info')
const follow = ref(true)
const list = ref<HTMLElement>()

const visible = computed(() =>
  filterLogs(props.entries, {
    stepId: scope.value === 'all' ? '' : props.stepId,
    ...(scope.value === 'item' && props.item !== undefined
      ? { item: props.item }
      : {}),
    level: level.value,
  }),
)

watch(
  () => props.item,
  (item) => {
    if (item === undefined)
      scope.value = scope.value === 'item' ? 'step' : scope.value
    else if (scope.value === 'step') scope.value = 'item'
  },
)

watch(
  () => visible.value.length,
  async () => {
    if (!follow.value) return
    await nextTick()
    if (list.value) list.value.scrollTop = list.value.scrollHeight
  },
)

const scopeOptions = computed(() => [
  ...(props.item !== undefined
    ? [
        {
          value: 'item' as const,
          label: t(`${area}.scopeItem`, {
            id: props.stepId,
            item: props.item,
          }),
        },
      ]
    : []),
  {
    value: 'step' as const,
    label:
      props.item === undefined
        ? t(`${area}.scopeStep`, { id: props.stepId })
        : t(`${area}.scopeStepItems`, { id: props.stepId }),
  },
  { value: 'all' as const, label: t(`${area}.scopeAll`) },
])
const levelOptions = computed(() =>
  logLevels.map((name) => ({
    value: name,
    label: t(`${area}.levelAbove`, { level: name }),
  })),
)

const levelTone: Record<LogLevel, string> = {
  debug: 'text-ink-muted',
  info: 'text-ink',
  warn: 'text-warning',
  error: 'text-danger',
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-end gap-x-6 gap-y-2">
      <div class="min-w-56">
        <SelectField
          v-model="scope"
          :label="t(`${area}.show`)"
          :options="scopeOptions"
        />
      </div>
      <div class="min-w-48">
        <SelectField
          v-model="level"
          :label="t(`${area}.level`)"
          :options="levelOptions"
        />
      </div>
      <div class="flex items-center gap-2 pb-2">
        <Toggle v-model="follow" :label="t(`${area}.follow`)" />
        <span class="text-body-sm">{{ t(`${area}.follow`) }}</span>
      </div>
    </div>
    <p
      class="text-body-sm"
      :class="state === 'failed' ? 'text-danger' : 'text-ink-muted'"
      role="status"
      data-test="stream-status"
    >
      {{ streamLabel(state, error, t) }}
    </p>
    <p v-if="dropped" class="text-ink-muted text-body-sm">
      {{ t(`${area}.dropped`, { count: dropped }) }}
    </p>
    <div
      ref="list"
      role="log"
      :aria-label="t(`${area}.aria`)"
      aria-live="off"
      tabindex="0"
      class="border-line bg-surface-muted text-caption rounded-control max-h-96 overflow-auto border p-2 font-mono"
    >
      <ol>
        <li v-if="!visible.length" class="text-ink-muted p-1">
          {{ t(`${area}.none`) }}
        </li>
        <li
          v-for="entry in visible"
          :key="entry.seq"
          class="flex flex-wrap gap-x-3 break-words py-0.5"
        >
          <span class="text-ink-muted">{{ logTime(entry.at) }}</span>
          <span
            class="w-12 shrink-0 font-bold uppercase"
            :class="levelTone[entry.level]"
          >
            {{ entry.level }}
          </span>
          <span
            v-if="
              entry.stepId &&
              (scope === 'all' ||
                (scope === 'step' && entry.item !== undefined))
            "
            class="text-ink-muted"
          >
            {{ scope === 'all' ? entry.stepId : '' }}
            <template v-if="entry.item !== undefined">
              {{ t(`${area}.item`, { item: entry.item }) }}
            </template>
          </span>
          <span class="min-w-0 grow">{{ entry.message }}</span>
          <span v-if="entry.fields" class="text-ink-muted">
            {{ JSON.stringify(entry.fields) }}
          </span>
        </li>
      </ol>
    </div>
  </div>
</template>
