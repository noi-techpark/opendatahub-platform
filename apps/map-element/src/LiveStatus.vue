<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { computed } from 'vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'

export interface LiveLine {
  layerId: string
  title: string
  state: 'waiting' | 'ok' | 'error'
  count: number
  updatedAt: number | undefined
  reason: 'status' | 'size' | 'format' | 'url' | 'timeout' | undefined
  address: string
}

const props = defineProps<{ lines: LiveLine[]; now: number; text: MapText }>()

const emit = defineEmits<{ refresh: [layerId: string] }>()

function ago(updatedAt: number | undefined) {
  if (updatedAt === undefined) return ''
  const seconds = Math.max(0, Math.round((props.now - updatedAt) / 1000))
  if (seconds < 5) return props.text.live.justNow
  if (seconds < 90) return fill(props.text.live.secondsAgo, { seconds })
  return fill(props.text.live.minutesAgo, { minutes: Math.round(seconds / 60) })
}

const messages = computed(() =>
  props.lines.map((line) => {
    const values = { layer: line.title, address: line.address }
    if (line.state === 'waiting') return fill(props.text.live.waiting, values)
    if (line.state === 'ok') {
      const template =
        line.count === 1 ? props.text.live.statusOne : props.text.live.status
      return fill(template, {
        ...values,
        count: line.count,
        time: ago(line.updatedAt),
      })
    }
    if (line.reason === 'size') return fill(props.text.live.tooBig, values)
    if (line.reason === 'format')
      return fill(props.text.live.unreadable, values)
    return fill(props.text.live.failed, values)
  }),
)
</script>

<template>
  <div
    v-if="lines.length"
    class="flex max-w-[min(32rem,calc(100%-1rem))] flex-col gap-1"
  >
    <p
      v-for="(line, index) in lines"
      :key="line.layerId"
      :data-live="line.layerId"
      :class="[
        'text-body-sm rounded-control bg-surface pointer-events-auto flex flex-wrap items-center gap-2 border px-3 py-1.5',
        line.state === 'error'
          ? 'border-danger text-danger'
          : 'border-line text-ink',
      ]"
    >
      <span>{{ messages[index] }}</span>
      <Button size="xs" variant="ghost" @click="emit('refresh', line.layerId)">
        {{ text.live.readNow }}
      </Button>
    </p>
  </div>
</template>
