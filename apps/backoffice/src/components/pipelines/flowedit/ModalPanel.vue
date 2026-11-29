<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

const { t } = useMessages()

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    // The design-system modal stops at 560px; code, diffs and tables need these wider panels.
    size?: 'md' | 'lg' | 'full'
  }>(),
  { subtitle: '', size: 'md' },
)
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()
const id = useId()
let opener: HTMLElement | null = null
let pressedOnBackdrop = false

onMounted(() => {
  opener = document.activeElement as HTMLElement | null
  if (dialog.value?.showModal) dialog.value.showModal()
  else dialog.value?.setAttribute('open', '')
  void nextTick(() =>
    dialog.value
      ?.querySelector<HTMLElement>('[data-modal-close]')
      ?.focus({ preventScroll: true }),
  )
})

onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close?.()
  if (opener?.isConnected) opener.focus()
})

function onCancel(event: Event) {
  event.preventDefault()
  const active = document.activeElement as HTMLElement | null
  if (active?.closest('.cm-editor')) return
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (
    event.key === 'Escape' &&
    (event.target as HTMLElement | null)?.closest('.cm-editor')
  )
    event.preventDefault()
}

function onDown(event: MouseEvent) {
  pressedOnBackdrop = event.target === dialog.value
}

function onClick(event: MouseEvent) {
  if (pressedOnBackdrop && event.target === dialog.value) emit('close')
  pressedOnBackdrop = false
}
</script>

<template>
  <dialog
    ref="dialog"
    class="modal-panel"
    :class="`modal-${size}`"
    :aria-labelledby="`${id}-title`"
    data-testid="modal-panel"
    @cancel="onCancel"
    @keydown="onKeydown"
    @mousedown="onDown"
    @click="onClick"
  >
    <div class="bg-surface text-ink flex h-full min-h-0 flex-col">
      <div
        class="border-line flex items-start justify-between gap-2 border-b px-4 py-3"
      >
        <div class="flex min-w-0 flex-col">
          <h2 :id="`${id}-title`" class="text-title-sm truncate">
            {{ title }}
          </h2>
          <p v-if="subtitle" class="text-ink-muted text-body-sm truncate">
            {{ subtitle }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <slot name="actions" />
          <Button
            variant="ghost"
            size="sm"
            data-modal-close
            data-testid="close-panel"
            @click="emit('close')"
          >
            {{ t('common.close') }}
            <span class="sr-only"> {{ title }}</span>
          </Button>
        </div>
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        <slot />
      </div>
    </div>
  </dialog>
</template>

<style>
dialog.modal-panel {
  position: fixed;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgb(var(--color-line));
  border-radius: 4px;
  background: rgb(var(--color-surface));
  color: rgb(var(--color-ink));
  box-shadow: 0 6px 16px rgb(var(--color-ink) / 0.12);
  max-width: none;
  max-height: none;
}

dialog.modal-panel:not([open]) {
  display: none;
}

dialog.modal-panel.modal-md {
  width: min(40rem, calc(100vw - 32px));
  height: min(46rem, calc(100vh - 48px));
}

dialog.modal-panel.modal-lg {
  width: min(64rem, calc(100vw - 32px));
  height: calc(100vh - 48px);
}

dialog.modal-panel.modal-full {
  inset: 24px;
  width: calc(100vw - 48px);
  height: calc(100vh - 48px);
  margin: 0;
}

dialog.modal-panel::backdrop {
  background: rgb(var(--color-ink) / 0.55);
}
</style>
