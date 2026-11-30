<script setup lang="ts">
import { Button, focusRing } from 'opendatahub-vue-design'
import {
  elapsed,
  liveAnnouncement,
  liveChipText,
} from '@opendatahub/catalog-ui'
import type { LiveChipKey } from '@opendatahub/catalog-ui'
import type { LiveLine } from '@opendatahub/catalog-ui/vue/live-layers'
import { useLiveStatus } from '@opendatahub/catalog-ui/vue/live-status'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'

const props = defineProps<{ lines: LiveLine[]; now: number }>()
const emit = defineEmits<{ refresh: [layerId: string] }>()

const { t } = useMessages()
const { summary, open, panelId, toggle, close } = useLiveStatus(
  () => props.lines,
)
const button = ref<HTMLButtonElement>()

const say = (key: LiveChipKey, values?: Record<string, string | number>) =>
  t(`discovery.map.live.${key}`, values)

function ago(updatedAt: number | undefined) {
  const passed =
    updatedAt === undefined
      ? undefined
      : elapsed(new Date(updatedAt).toISOString(), props.now)
  if (!passed) return ''
  if (passed.unit === 'now') {
    return t('discovery.distribution.reachability.ago.now')
  }
  return t(`discovery.distribution.reachability.ago.${passed.unit}`, {
    count: passed.amount,
  })
}

const dot = {
  waiting: 'bg-ink-disabled',
  live: 'bg-accent',
  warning: 'bg-warning-dot',
}
const text = computed(() =>
  liveChipText(summary.value, say, ago(summary.value.updatedAt)),
)
const announcement = computed(() => liveAnnouncement(summary.value, say))

function detail(line: LiveLine) {
  if (line.state === 'waiting') return t('discovery.map.live.rowWaiting')
  if (line.state === 'ok') {
    const count = say(line.count === 1 ? 'vehiclesOne' : 'vehicles', {
      count: line.count,
    })
    return `${count} · ${ago(line.updatedAt)}`
  }
  if (line.reason === 'size') return t('discovery.map.live.tooBig')
  if (line.reason === 'format') return t('discovery.map.live.unreadable')
  return t('discovery.map.live.failed')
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
      <span class="min-w-0 truncate" :title="text">{{ text }}</span>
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
      :aria-label="t('discovery.map.live.list')"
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
            {{ t('discovery.map.live.retry') }}
          </Button>
        </template>
      </li>
    </ul>
  </div>
</template>
