<script setup lang="ts">
import { Button, focusRing } from 'opendatahub-vue-design'
import { liveAnnouncement, liveChipText } from '@opendatahub/catalog-ui'
import type { LiveChipKey } from '@opendatahub/catalog-ui'
import type { LiveLine } from '@opendatahub/catalog-ui/vue/live-layers'
import { useLiveStatus } from '@opendatahub/catalog-ui/vue/live-status'
import { computed, ref } from 'vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'

const props = defineProps<{ lines: LiveLine[]; now: number; text: MapText }>()

const emit = defineEmits<{ refresh: [layerId: string] }>()

const { summary, open, panelId, toggle, close } = useLiveStatus(
  () => props.lines,
)
const button = ref<HTMLButtonElement>()

const say = (key: LiveChipKey, values: Record<string, string | number> = {}) =>
  fill(props.text.live[key], values)

function ago(updatedAt: number | undefined) {
  if (updatedAt === undefined) return ''
  const seconds = Math.max(0, Math.round((props.now - updatedAt) / 1000))
  if (seconds < 5) return props.text.live.justNow
  if (seconds < 90) return fill(props.text.live.secondsAgo, { seconds })
  return fill(props.text.live.minutesAgo, { minutes: Math.round(seconds / 60) })
}

const dot = {
  waiting: 'bg-ink-disabled',
  live: 'bg-accent',
  warning: 'bg-warning-dot',
}
const chip = computed(() =>
  liveChipText(summary.value, say, ago(summary.value.updatedAt)),
)
const announcement = computed(() => liveAnnouncement(summary.value, say))

function detail(line: LiveLine) {
  if (line.state === 'waiting') return props.text.live.rowWaiting
  if (line.state === 'ok') {
    const count = say(line.count === 1 ? 'vehiclesOne' : 'vehicles', {
      count: line.count,
    })
    return `${count} · ${ago(line.updatedAt)}`
  }
  if (line.reason === 'size') return props.text.live.tooBig
  if (line.reason === 'format') return props.text.live.unreadable
  return props.text.live.failed
}

function closeAndFocus() {
  if (!open.value) return
  close()
  button.value?.focus()
}
</script>

<template>
  <div
    v-if="lines.length"
    class="pointer-events-auto flex max-w-full flex-col items-center gap-1"
    @keydown.esc="closeAndFocus"
  >
    <span role="status" class="sr-only">{{ announcement }}</span>
    <button
      ref="button"
      type="button"
      data-live-chip
      :aria-expanded="open"
      :aria-controls="panelId"
      :class="[
        'text-body-sm rounded-control bg-surface flex max-w-full items-center gap-2 border px-3 py-1.5',
        summary.state === 'warning' ? 'border-warning-dot' : 'border-line',
        focusRing,
      ]"
      @click="toggle"
    >
      <span
        :class="['size-2.5 shrink-0 rounded-full', dot[summary.state]]"
        aria-hidden="true"
      />
      <span class="min-w-0 truncate" :title="chip">{{ chip }}</span>
      <svg
        viewBox="0 0 12 12"
        class="size-3 shrink-0 transition-transform"
        :class="open ? 'rotate-180' : ''"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
      </svg>
    </button>
    <ul
      v-show="open"
      :id="panelId"
      :aria-label="text.live.list"
      class="text-body-sm rounded-control bg-surface divide-line border-line max-h-64 w-72 max-w-full divide-y overflow-y-auto border"
    >
      <li
        v-for="line in lines"
        :key="line.layerId"
        :data-live="line.layerId"
        :data-state="line.state"
        class="flex flex-col gap-0.5 px-3 py-1.5"
      >
        <span class="font-bold">{{ line.title }}</span>
        <span
          :class="line.state === 'error' ? 'text-danger' : 'text-ink-muted'"
        >
          {{ detail(line) }}
        </span>
        <template v-if="line.state === 'error'">
          <span class="text-caption text-ink-muted break-all">{{
            line.address
          }}</span>
          <Button
            size="xs"
            variant="ghost"
            class="self-start"
            @click="emit('refresh', line.layerId)"
          >
            {{ text.live.retry }}
          </Button>
        </template>
      </li>
    </ul>
  </div>
</template>
