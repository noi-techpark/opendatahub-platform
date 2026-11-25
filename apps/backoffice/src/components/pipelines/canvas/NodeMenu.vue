<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { nextTick, onMounted, ref, useId } from 'vue'

defineProps<{ stepId: string; x: number; y: number }>()
const emit = defineEmits<{
  choose: [action: 'edit' | 'add' | 'connect' | 'delete']
  close: []
}>()

const { t } = useMessages()
const menu = ref<HTMLElement>()
const id = useId()

const items = [
  { action: 'edit', label: 'backoffice.pipelines.canvas.menu.edit' },
  { action: 'add', label: 'backoffice.pipelines.canvas.menu.add' },
  { action: 'connect', label: 'backoffice.pipelines.canvas.menu.connect' },
  { action: 'delete', label: 'backoffice.pipelines.canvas.menu.delete' },
] as const

function buttons() {
  return [
    ...(menu.value?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? []),
  ]
}

onMounted(() => nextTick(() => buttons()[0]?.focus()))

function onKeydown(event: KeyboardEvent) {
  const all = buttons()
  const at = all.indexOf(document.activeElement as HTMLElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    all[(at + 1) % all.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    all[(at - 1 + all.length) % all.length]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    all[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    all[all.length - 1]?.focus()
  } else if (event.key === 'Escape' || event.key === 'Tab') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
  }
}
</script>

<template>
  <div
    ref="menu"
    role="menu"
    :aria-label="t('backoffice.pipelines.canvas.menu.label', { step: stepId })"
    class="node-menu border-line-strong bg-surface text-body rounded-control absolute z-20 flex min-w-48 flex-col border p-1 shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
    :style="{ left: `${x}px`, top: `${y}px` }"
    data-testid="node-menu"
    @keydown="onKeydown"
  >
    <button
      v-for="item in items"
      :id="`${id}-${item.action}`"
      :key="item.action"
      type="button"
      role="menuitem"
      class="hover:bg-surface-muted focus-visible:bg-surface-muted rounded-inner min-h-9 px-3 text-left"
      :class="item.action === 'delete' ? 'text-danger' : 'text-ink'"
      @click="emit('choose', item.action)"
    >
      {{ t(item.label) }}
    </button>
  </div>
</template>
