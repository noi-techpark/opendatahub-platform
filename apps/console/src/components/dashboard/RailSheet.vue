<script setup lang="ts">
import { inject } from 'vue'
import type { RailSide } from '../../ui/rail.ts'
import { railWidth } from '../../ui/rail.ts'
import { railPanelsKey } from './rail-context.ts'

const panels = inject(railPanelsKey)

defineProps<{
  /** `beside` is a column next to the dashboard, which narrows to make room; `over` is a side sheet over its right edge, which moves nothing; `sheet` rises from the lower edge of a phone. */
  side: RailSide
  /** Folded into the bar, which stays on screen; the panel keeps its content. */
  minimized: boolean
  /** The id of the heading that names the panel. */
  labelledby: string
}>()
</script>

<template>
  <aside
    :ref="
      (element) =>
        panels && (panels.panel.value = element as HTMLElement | null)
    "
    role="dialog"
    aria-modal="false"
    :aria-labelledby="labelledby"
    :class="[
      'bg-surface border-line flex flex-col border',
      minimized ? 'hidden' : '',
      side === 'beside'
        ? 'rounded-control sticky top-[calc(var(--odh-header-height,65px)+1rem)] max-h-[calc(100dvh-var(--odh-header-height,65px)-2rem)] shrink-0 self-start'
        : side === 'over'
          ? [
              'fixed bottom-0 top-[var(--odh-header-height,65px)] z-40 border-y-0',
              panels?.edge.value === 'left'
                ? 'left-0 border-l-0 shadow-[8px_0_24px_rgb(var(--color-ink)/0.14)]'
                : 'right-0 border-r-0 shadow-[-8px_0_24px_rgb(var(--color-ink)/0.14)]',
            ]
          : 'rounded-t-control fixed inset-x-0 bottom-0 z-40 max-h-[52dvh] border-b-0 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(var(--color-ink)/0.14)]',
    ]"
    :style="side === 'sheet' ? undefined : { width: `${railWidth}px` }"
    data-testid="add-widget-rail"
    :data-side="side"
  >
    <div class="border-line relative shrink-0 border-b py-2 pl-4 pr-2">
      <slot name="header" />
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
      <slot />
    </div>
    <div v-if="$slots.footer" class="border-line shrink-0 border-t px-4 py-3">
      <slot name="footer" />
    </div>
  </aside>
  <div
    v-if="minimized"
    :ref="
      (element) => panels && (panels.bar.value = element as HTMLElement | null)
    "
    :class="[
      'border-accent bg-surface rounded-control fixed z-40 flex items-center gap-2 border-2 py-2 pl-4 pr-2 shadow-[0_8px_24px_rgb(var(--color-ink)/0.18)]',
      side === 'sheet'
        ? 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
        : 'bottom-4 right-4 max-w-[28rem]',
    ]"
    role="group"
    :aria-labelledby="labelledby"
    data-testid="add-widget-bar"
  >
    <slot name="bar" />
  </div>
</template>
