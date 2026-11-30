<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { elapsed } from '@opendatahub/catalog-ui'
import type { LiveLine } from '@opendatahub/catalog-ui/vue/live-layers'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{ lines: LiveLine[]; now: number }>()
const emit = defineEmits<{ refresh: [layerId: string] }>()

const { t } = useMessages()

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

function sentence(line: LiveLine) {
  const values = { layer: line.title }
  if (line.state === 'waiting') return t('discovery.map.live.waiting', values)
  if (line.state === 'ok') {
    return t(
      line.count === 1
        ? 'discovery.map.live.statusOne'
        : 'discovery.map.live.status',
      { ...values, count: line.count, time: ago(line.updatedAt) },
    )
  }
  if (line.reason === 'size') return t('discovery.map.live.tooBig', values)
  if (line.reason === 'format') {
    return t('discovery.map.live.unreadable', values)
  }
  return t('discovery.map.live.failed', values)
}

const sentences = computed(() => props.lines.map(sentence))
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
      <span>{{ sentences[index] }}</span>
      <Button size="xs" variant="ghost" @click="emit('refresh', line.layerId)">
        {{ t('discovery.map.live.readNow') }}
      </Button>
    </p>
  </div>
</template>
