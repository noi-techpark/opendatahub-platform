<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { describeOptions } from '../../dashboard/store-options.ts'
import type { Options } from '@opendatahub/widgets/core'
import type { StoreWidget } from '../../dashboard/store-api.ts'
import { useAppContext } from '../../context.ts'
import { focusRing } from 'opendatahub-vue-design'
import StoreConsequence from './StoreConsequence.vue'
import StoreDetails from './StoreDetails.vue'

defineProps<{
  widget: StoreWidget
  /** What the link gave the widget. */
  given: Options
}>()

const { t } = useMessages()
const { config } = useAppContext()
const settings = config.storeWidgets

const open = ref(false)
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()

function close() {
  if (!open.value) return
  open.value = false
  trigger.value?.focus()
}

function onPointerDown(event: PointerEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) {
    open.value = false
  }
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() =>
  document.removeEventListener('pointerdown', onPointerDown),
)
</script>

<template>
  <span ref="root" class="inline-flex" @keydown.esc.stop="close">
    <button
      ref="trigger"
      type="button"
      :class="[
        'bg-warning-soft text-warning rounded-control text-tag inline-flex min-h-[22px] items-center px-[7px] py-0.5 uppercase',
        focusRing,
      ]"
      aria-controls="risky-popover"
      :aria-expanded="open"
      data-risky
      @click="open = !open"
    >
      <TriangleAlert class="mr-1 size-3.5 shrink-0" aria-hidden="true" />
      {{ t('dashboard.risky.label') }}
    </button>
    <div
      v-if="open"
      id="risky-popover"
      role="dialog"
      :aria-label="t('dashboard.risky.about')"
      class="bg-surface border-line rounded-control absolute inset-x-2 top-full z-50 mt-1 flex max-h-[min(24rem,40dvh)] flex-col gap-3 overflow-y-auto overscroll-contain border p-3 shadow-[0_8px_24px_rgb(var(--color-ink)/0.18)]"
      data-testid="risky-popover"
    >
      <StoreConsequence :publisher="widget.publisher" :settings="settings" />
      <StoreDetails
        v-if="settings"
        :widget="widget"
        :settings="settings"
        :options="describeOptions(given)"
      />
    </div>
  </span>
</template>
