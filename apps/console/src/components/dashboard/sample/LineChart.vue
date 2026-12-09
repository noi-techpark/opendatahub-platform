<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { indexAt, pathOf, valueAxis } from '../../../format/chart.ts'
import type { Point } from '../../../format/chart.ts'
import { formatDay, formatWeekday } from '../../../format/intl.ts'
import LineKey from './LineKey.vue'

export interface LineSeries {
  name: string
  values: readonly number[]
}

const props = defineProps<{
  /** The x of each value: a moment in milliseconds. */
  days: readonly number[]
  /** One line each, told apart by colour and by dashes, in the order given. */
  series: readonly LineSeries[]
  lang: string
  /** Names the chart and its table, which holds every value for a screen reader. */
  label: string
  totalLabel: string
  /** The words of a value of the axis, and of a value in the readout and the table. */
  axisValue: (value: number) => string
  readoutValue: (value: number) => string
}>()

const tones = [
  { line: 'stroke-chart-3', dot: 'fill-chart-3', dash: undefined },
  { line: 'stroke-chart-4', dot: 'fill-chart-4', dash: '6 3' },
  { line: 'stroke-chart-5', dot: 'fill-chart-5', dash: '2 3' },
]
const toneOf = (index: number) => tones[index % tones.length]!

const margin = { left: 40, right: 8, top: 8, bottom: 24 }
const READOUT_WIDTH = 190
const READOUT_GAP = 14
const plot = ref<HTMLElement>()
const size = ref({ width: 480, height: 200 })
const cursor = ref<number | null>(null)
let observer: ResizeObserver | undefined

onMounted(() => {
  const element = plot.value
  if (!element) return
  size.value = {
    width: element.clientWidth || size.value.width,
    height: element.clientHeight || size.value.height,
  }
  observer = new ResizeObserver((entries) => {
    const box = entries[0]?.contentRect
    if (box && box.width > 0 && box.height > 0) {
      size.value = { width: box.width, height: box.height }
    }
  })
  observer.observe(element)
})
onBeforeUnmount(() => observer?.disconnect())

const inner = computed(() => ({
  width: size.value.width - margin.left - margin.right,
  height: size.value.height - margin.top - margin.bottom,
}))
const axis = computed(() =>
  valueAxis(Math.max(...props.series.flatMap((line) => line.values))),
)
const x = (index: number) =>
  margin.left + (index / Math.max(1, props.days.length - 1)) * inner.value.width
const y = (value: number) =>
  margin.top + inner.value.height * (1 - value / axis.value.max)

const lines = computed(() =>
  props.series.map((line, index) => ({
    name: line.name,
    tone: toneOf(index),
    path: pathOf(
      line.values.map((value, at): Point => ({ x: x(at), y: y(value) })),
    ),
  })),
)

const dayAt = (index: number) => formatDay(props.lang, props.days[index]!)

const labelled = computed(() => {
  const last = props.days.length - 1
  return size.value.width < 500
    ? [0, Math.floor(last / 2), last]
    : [0, Math.round(last / 3), Math.round((2 * last) / 3), last]
})
const anchorOf = (index: number) =>
  index === 0 ? 'start' : index === props.days.length - 1 ? 'end' : 'middle'

const totalOf = (index: number) =>
  props.series.reduce((sum, line) => sum + line.values[index]!, 0)

const readout = computed(() => {
  const at = cursor.value
  if (at === null) return undefined
  const point = x(at)
  const beside = point + READOUT_GAP
  const room = size.value.width - READOUT_WIDTH
  // On the left of the point when there is no room on its right, and never past either edge.
  const left = beside > room ? point - READOUT_GAP - READOUT_WIDTH : beside
  return {
    at,
    day: formatWeekday(props.lang, props.days[at]!),
    values: props.series.map((line, index) => ({
      name: line.name,
      tone: toneOf(index),
      value: line.values[at]!,
    })),
    total: totalOf(at),
    x: point,
    left: Math.max(0, Math.min(room, left)),
  }
})
const spoken = computed(() =>
  readout.value
    ? [
        readout.value.day,
        ...readout.value.values.map(
          (entry) => `${entry.name} ${props.readoutValue(entry.value)}`,
        ),
        `${props.totalLabel} ${props.readoutValue(readout.value.total)}`,
      ].join(', ')
    : '',
)

/** A touch reads a day as a pointer does: where it lands is the day. */
function track(event: PointerEvent) {
  const box = (event.currentTarget as Element).getBoundingClientRect()
  cursor.value = indexAt(
    event.clientX - box.left - margin.left,
    inner.value.width,
    props.days.length,
  )
}

function step(event: KeyboardEvent) {
  const last = props.days.length - 1
  if (event.key === 'Escape') {
    if (cursor.value === null) return
    event.preventDefault()
    cursor.value = null
    return
  }
  const from = cursor.value ?? (event.key === 'ArrowLeft' ? last + 1 : -1)
  const moves: Record<string, number> = {
    ArrowLeft: Math.max(0, from - 1),
    ArrowRight: Math.min(last, from + 1),
    Home: 0,
    End: last,
  }
  if (!Object.hasOwn(moves, event.key)) return
  event.preventDefault()
  cursor.value = moves[event.key]!
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-2">
    <ul class="text-body-sm text-ink-muted flex flex-wrap gap-x-4 gap-y-1">
      <li
        v-for="(line, index) in series"
        :key="line.name"
        class="flex items-center gap-1.5"
      >
        <LineKey :stroke="toneOf(index).line" :dash="toneOf(index).dash" />
        {{ line.name }}
      </li>
    </ul>
    <div
      ref="plot"
      class="focus-visible:outline-focus relative min-h-24 flex-1 outline-offset-2"
      role="group"
      tabindex="0"
      :aria-label="label"
      @keydown="step"
      @blur="cursor = null"
    >
      <svg
        :width="size.width"
        :height="size.height"
        class="absolute inset-0 block touch-pan-y"
        data-testid="chart-plot"
        aria-hidden="true"
        @pointerdown="track"
        @pointermove="track"
        @pointerleave="cursor = null"
      >
        <g v-for="tick in axis.ticks" :key="tick">
          <line
            :x1="margin.left"
            :x2="size.width - margin.right"
            :y1="y(tick)"
            :y2="y(tick)"
            :class="tick === 0 ? 'stroke-ink-disabled' : 'stroke-line'"
          />
          <text
            :x="margin.left - 8"
            :y="y(tick) + 4"
            text-anchor="end"
            class="fill-ink-subtle text-caption"
          >
            {{ axisValue(tick) }}
          </text>
        </g>
        <text
          v-for="index in labelled"
          :key="index"
          :x="x(index)"
          :y="size.height - 6"
          :text-anchor="anchorOf(index)"
          class="fill-ink-subtle text-caption"
        >
          {{ dayAt(index) }}
        </text>
        <path
          v-for="line in lines"
          :key="line.name"
          :d="line.path"
          fill="none"
          :class="line.tone.line"
          stroke-width="2"
          stroke-linejoin="round"
          :stroke-dasharray="line.tone.dash"
        />
        <g v-if="readout">
          <line
            :x1="readout.x"
            :x2="readout.x"
            :y1="margin.top"
            :y2="margin.top + inner.height"
            class="stroke-ink-subtle"
            stroke-dasharray="3 3"
          />
          <circle
            v-for="entry in readout.values"
            :key="entry.name"
            :cx="readout.x"
            :cy="y(entry.value)"
            r="4"
            :class="[entry.tone.dot, 'stroke-surface']"
            stroke-width="2"
          />
        </g>
        <rect
          :x="margin.left"
          :y="margin.top"
          :width="inner.width"
          :height="inner.height"
          fill="transparent"
        />
      </svg>
      <div
        v-if="readout"
        class="border-line bg-surface text-body-sm pointer-events-none absolute top-2 z-10 rounded-md border px-2.5 py-2 shadow-md"
        :style="{
          width: `${READOUT_WIDTH}px`,
          left: `${readout.left}px`,
        }"
        data-testid="chart-readout"
      >
        <p class="mb-1 font-bold">{{ readout.day }}</p>
        <p
          v-for="entry in readout.values"
          :key="entry.name"
          class="flex justify-between gap-3 tabular-nums"
        >
          <span class="flex items-center gap-1.5">
            <LineKey :stroke="entry.tone.line" :dash="entry.tone.dash" />
            {{ entry.name }}
          </span>
          <span>{{ readoutValue(entry.value) }}</span>
        </p>
        <p
          class="border-line mt-1 flex justify-between gap-3 border-t pt-1 font-bold tabular-nums"
        >
          <span>{{ totalLabel }}</span>
          <span>{{ readoutValue(readout.total) }}</span>
        </p>
      </div>
      <p class="sr-only" role="status">{{ spoken }}</p>
    </div>
    <div class="sr-only">
      <table>
        <caption>
          {{
            label
          }}
        </caption>
        <thead>
          <tr>
            <td />
            <th v-for="line in series" :key="line.name" scope="col">
              {{ line.name }}
            </th>
            <th scope="col">{{ totalLabel }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(day, index) in days" :key="day">
            <th scope="row">{{ formatWeekday(lang, day) }}</th>
            <td v-for="line in series" :key="line.name">
              {{ readoutValue(line.values[index]!) }}
            </td>
            <td>{{ readoutValue(totalOf(index)) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
