<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import type { StepValue } from '../../../composables/engine-types.ts'
import { loadStepSample } from '../../../composables/use-engine.ts'
import { fileTarget, type FileSide } from '../engine.ts'
import { useFormat } from '../forms/use-format.ts'
import MapButton, { type MapTarget } from './MapButton.vue'
import SchemaList from './SchemaList.vue'
import { startRefDrag } from './ref-drag.ts'
import {
  parseLines,
  rowsOf,
  tableOf,
  typeOfValue,
  type ViewMode,
} from './schema.ts'

const props = defineProps<{
  name: string
  value: StepValue
  mode: ViewMode
  runId: string
  stepId: string
  side: FileSide
  item?: number
  canDownload: boolean
  // The reference path of the value, empty when it cannot be mapped.
  path: string
  targets: MapTarget[]
}>()
const emit = defineEmits<{ map: [path: string, input: string] }>()

const { t } = useMessages()
const format = useFormat()

const file = computed(() => props.value.file)
const readable = computed(
  () => file.value !== undefined && !file.value.expired && props.canDownload,
)

const sample = useQuery({
  queryKey: computed(
    () =>
      [
        'engine',
        'sample',
        props.runId,
        props.stepId,
        props.name,
        props.side,
        props.item ?? null,
      ] as const,
  ),
  queryFn: async () => {
    const found = file.value!
    const { stepId, output, side, item } = fileTarget(found, {
      stepId: props.stepId,
      output: props.name,
      ...(props.side === 'input' ? { side: props.side } : {}),
      ...(props.item !== undefined ? { item: props.item } : {}),
    })
    return loadStepSample(props.runId, stepId, output, 20, { side, item })
  },
  enabled: readable,
  retry: false,
  staleTime: 60_000,
})

const entries = computed(() =>
  sample.data.value === undefined ? [] : parseLines(sample.data.value),
)
const content = computed<unknown>(() => {
  if (file.value) return entries.value
  return props.value.value
})
const text = computed(() => {
  const value = props.value.value
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2)
})
const rows = computed(() => {
  if (file.value) {
    // Fields of a file are listed, but a reference cannot reach into one.
    return rowsOf(entries.value, props.path).map((row) => ({
      ...row,
      path: '',
    }))
  }
  return rowsOf(content.value, props.path)
})
const table = computed(() => tableOf(content.value))
const scalar = computed(
  () => !file.value && table.value === undefined && !props.value.truncated,
)
</script>

<template>
  <section
    class="border-line rounded-control flex flex-col gap-2 border p-2"
    :data-output="name"
    :aria-label="`${name}, ${value.type}`"
  >
    <div
      class="flex items-center gap-2"
      :class="path ? 'cursor-grab' : ''"
      :draggable="Boolean(path)"
      @dragstart="path && startRefDrag($event, path)"
    >
      <span class="text-body-sm truncate font-mono font-semibold">{{
        name
      }}</span>
      <span class="text-ink-muted text-caption shrink-0">{{ value.type }}</span>
      <span v-if="path" class="ml-auto shrink-0">
        <MapButton
          :path="path"
          :targets="targets"
          @map="(from, input) => emit('map', from, input)"
        />
      </span>
    </div>
    <template v-if="file">
      <p class="text-ink-muted text-caption">
        <span class="font-mono">{{ file.name }}</span>,
        {{ format.bytes(file.size) }}
        <template v-if="file.lines !== undefined"
          >,
          {{
            t('backoffice.pipelines.ndv.card.lines', {
              count: format.number(file.lines),
            })
          }}</template
        >, {{ file.mediaType }}
      </p>
      <p v-if="file.expired" class="text-ink-muted text-caption">
        {{ t('backoffice.pipelines.ndv.card.expired') }}
      </p>
      <p v-else-if="!canDownload" class="text-ink-muted text-caption">
        {{ t('backoffice.pipelines.ndv.card.needsOperator') }}
      </p>
      <p
        v-else-if="sample.isPending.value"
        class="text-ink-muted text-caption"
        role="status"
      >
        {{ t('backoffice.pipelines.ndv.card.loading') }}
      </p>
      <p
        v-else-if="sample.error.value"
        class="text-danger text-caption"
        role="alert"
      >
        {{ errorText(sample.error.value, t) }}
      </p>
    </template>
    <p v-if="value.truncated" class="text-ink-muted text-caption">
      {{ t('backoffice.pipelines.ndv.card.truncated') }}
    </p>
    <template v-if="!file || (readable && sample.data.value !== undefined)">
      <template v-if="mode === 'schema'">
        <SchemaList
          v-if="rows.length"
          :rows="rows"
          :mappable="Boolean(path)"
          :targets="targets"
          :label="t('backoffice.pipelines.ndv.card.fieldsOf', { name })"
          @map="(from, input) => emit('map', from, input)"
        />
        <p v-else-if="scalar" class="text-caption font-mono">
          {{ typeOfValue(value.value) }}: {{ text }}
        </p>
        <p v-else class="text-ink-muted text-caption">
          {{ t('backoffice.pipelines.ndv.card.noFields') }}
        </p>
      </template>
      <div
        v-else-if="mode === 'table' && table"
        class="overflow-auto"
        tabindex="0"
        role="region"
        :aria-label="t('backoffice.pipelines.ndv.card.asTable', { name })"
      >
        <table class="text-caption w-full text-left">
          <caption class="sr-only">
            {{
              name
            }}
          </caption>
          <thead>
            <tr class="border-line text-ink-muted border-b">
              <th
                v-for="column in table.columns"
                :key="column"
                scope="col"
                class="whitespace-nowrap py-1 pr-3 font-semibold"
              >
                {{ column }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in table.rows"
              :key="index"
              class="border-line border-b"
            >
              <td
                v-for="(cellText, at) in row"
                :key="at"
                class="max-w-48 truncate py-1 pr-3 font-mono"
                :title="cellText"
              >
                {{ cellText }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <pre
        v-else
        tabindex="0"
        class="border-line bg-surface-muted rounded-control text-caption max-h-72 overflow-auto border p-2 font-mono"
        :aria-label="t('backoffice.pipelines.ndv.card.asJson', { name })"
        >{{
          file
            ? entries.length
              ? JSON.stringify(entries, null, 2)
              : sample.data.value
            : text
        }}</pre>
    </template>
  </section>
</template>
