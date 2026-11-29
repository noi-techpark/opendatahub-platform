<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { nextTick, ref, useId } from 'vue'

export interface MapTarget {
  // The input; empty to add a new input named after the field.
  name: string
  type?: string
  label?: string
}

const props = defineProps<{ path: string; targets: MapTarget[] }>()
const emit = defineEmits<{ map: [path: string, input: string] }>()

const { t } = useMessages()
const open = ref(false)
const id = useId()
const menu = ref<HTMLElement>()

async function toggle() {
  open.value = !open.value
  if (open.value) {
    await nextTick()
    menu.value?.querySelector<HTMLElement>('button')?.focus()
  }
}

function choose(input: string) {
  open.value = false
  emit('map', props.path, input)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    open.value = false
  }
}
</script>

<template>
  <span class="relative inline-flex" @keydown="onKeydown">
    <Button
      size="xs"
      class="map-button"
      :aria-expanded="open"
      :aria-controls="open ? id : undefined"
      :aria-label="t('backoffice.pipelines.ndv.map.button', { path })"
      @click="toggle"
    >
      {{ t('backoffice.pipelines.ndv.map.short') }}
    </Button>
    <span
      v-if="open"
      :id="id"
      ref="menu"
      role="group"
      :aria-label="t('backoffice.pipelines.ndv.map.group', { path })"
      class="border-line bg-surface rounded-control absolute left-0 top-full z-30 mt-1 flex min-w-40 flex-col border p-1 shadow-lg"
    >
      <span
        v-if="!targets.length"
        class="text-ink-muted text-caption px-2 py-1"
      >
        {{ t('backoffice.pipelines.ndv.map.noTargets') }}
      </span>
      <button
        v-for="target in targets"
        :key="target.name"
        type="button"
        class="hover:bg-surface-muted focus-visible:bg-surface-muted rounded-control text-body-sm px-2 py-1 text-left"
        :aria-label="
          t('backoffice.pipelines.ndv.map.to', {
            path,
            target: target.label ?? target.name,
          })
        "
        @click="choose(target.name)"
      >
        <span :class="target.label ? '' : 'font-mono'">{{
          target.label ?? target.name
        }}</span>
        <span v-if="target.type" class="text-ink-muted text-caption ml-1">{{
          target.type
        }}</span>
      </button>
    </span>
  </span>
</template>
