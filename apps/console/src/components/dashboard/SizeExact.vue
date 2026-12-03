<script setup lang="ts">
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from '@lucide/vue'
import { IconButton, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { Cell, Size, WidgetManifest } from '../../dashboard/types.ts'
import { breakpoints } from '../../dashboard/types.ts'
import { fieldLabelClass } from '../../ui/classes.ts'

const props = defineProps<{
  manifest: WidgetManifest
  cell: Cell
}>()

const emit = defineEmits<{
  resize: [size: Size]
  nudge: [dx: number, dy: number]
}>()

const { t } = useMessages()

function setSide(side: 'w' | 'h', text: string) {
  const value = Math.round(Number(text))
  if (!Number.isFinite(value) || value < 1) return
  emit('resize', { w: props.cell.w, h: props.cell.h, [side]: value })
}

const nudges = [
  { label: 'dashboard.rail.moveLeft', icon: ArrowLeft, dx: -1, dy: 0 },
  { label: 'dashboard.rail.moveUp', icon: ArrowUp, dx: 0, dy: -1 },
  { label: 'dashboard.rail.moveDown', icon: ArrowDown, dx: 0, dy: 1 },
  { label: 'dashboard.rail.moveRight', icon: ArrowRight, dx: 1, dy: 0 },
] as const
</script>

<template>
  <fieldset class="flex flex-col gap-3">
    <legend :class="[fieldLabelClass, 'mb-2']">
      {{ t('dashboard.rail.exact') }}
    </legend>
    <div class="flex flex-wrap items-end gap-3">
      <label class="flex flex-col gap-1">
        <span class="text-body-sm">{{ t('dashboard.rail.width') }}</span>
        <TextInput
          class="w-20"
          type="number"
          :min="manifest.minSize.w"
          :max="manifest.maxSize?.w ?? breakpoints.lg.cols"
          :model-value="String(cell.w)"
          @update:model-value="(value) => setSide('w', value)"
        />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-body-sm">{{ t('dashboard.rail.height') }}</span>
        <TextInput
          class="w-20"
          type="number"
          :min="manifest.minSize.h"
          :max="manifest.maxSize?.h ?? 12"
          :model-value="String(cell.h)"
          @update:model-value="(value) => setSide('h', value)"
        />
      </label>
      <div
        class="flex gap-1"
        role="group"
        :aria-label="t('dashboard.rail.move')"
      >
        <IconButton
          v-for="nudge in nudges"
          :key="nudge.label"
          :label="t(nudge.label)"
          size="md"
          @click="emit('nudge', nudge.dx, nudge.dy)"
        >
          <component :is="nudge.icon" class="size-4" aria-hidden="true" />
        </IconButton>
      </div>
    </div>
    <p class="text-body-sm text-ink-muted" data-testid="draft-position">
      {{
        t('dashboard.rail.exactHint', {
          columns: breakpoints.lg.cols,
          row: cell.y + 1,
          column: cell.x + 1,
        })
      }}
    </p>
  </fieldset>
</template>
