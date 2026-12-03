<script setup lang="ts">
import { X } from '@lucide/vue'
import { Button, IconButton } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { onBeforeUnmount, onMounted, watch } from 'vue'

const props = defineProps<{
  message: string
  actionLabel: string
}>()

const emit = defineEmits<{
  action: []
  dismiss: []
}>()

/** How long the toast stays before it goes away by itself. */
const TOAST_MS = 8000

const { t } = useMessages()
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  timer = setTimeout(() => emit('dismiss'), TOAST_MS)
}

function hold() {
  clearTimeout(timer)
}

onMounted(arm)
watch(() => props.message, arm)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <!-- The page's live region says what was added; the toast stays while a pointer or focus is on it. -->
  <div
    class="bg-ink text-surface rounded-control fixed bottom-4 left-1/2 z-50 flex w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-2 py-2 pl-4 pr-2 shadow-[0_8px_24px_rgb(var(--color-ink)/0.3)]"
    data-testid="undo-toast"
    @mouseenter="hold"
    @mouseleave="arm"
    @focusin="hold"
    @focusout="arm"
  >
    <span class="text-body-sm min-w-0 flex-1">{{ message }}</span>
    <Button variant="secondary" size="sm" @click="emit('action')">{{
      actionLabel
    }}</Button>
    <IconButton
      :label="t('common.close')"
      size="md"
      class="text-surface"
      @click="emit('dismiss')"
    >
      <X class="size-4" aria-hidden="true" />
    </IconButton>
  </div>
</template>
