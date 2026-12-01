<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { focusRing } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { CellMap } from '../../dashboard/layout.ts'
import { freeGaps } from '../../dashboard/placement.ts'
import { gridMargin, rowHeight } from '../../dashboard/types.ts'
import type { Cell } from '../../dashboard/types.ts'

const props = defineProps<{
  cells: CellMap
  cols: number
  /** The grid's width in pixels, which the columns share as the grid does. */
  width: number
}>()

const emit = defineEmits<{
  addHere: [area: Cell]
}>()

const { t } = useMessages()

const gaps = computed(() => freeGaps(props.cells, props.cols))
const column = computed(
  () => (props.width - gridMargin * (props.cols + 1)) / props.cols,
)

// The same arithmetic as the grid's items, so a slot covers exactly the free cells.
const boxOf = (area: Cell) => ({
  left: `${gridMargin + area.x * (column.value + gridMargin)}px`,
  top: `${gridMargin + area.y * (rowHeight + gridMargin)}px`,
  width: `${area.w * column.value + (area.w - 1) * gridMargin}px`,
  height: `${area.h * rowHeight + (area.h - 1) * gridMargin}px`,
})
</script>

<template>
  <div
    class="pointer-events-none absolute inset-0 z-[1]"
    data-testid="grid-slots"
  >
    <button
      v-for="area in gaps"
      :key="`${area.x}-${area.y}`"
      type="button"
      :class="[
        'rounded-control border-accent/60 bg-surface/60 text-accent hover:bg-accent/5 pointer-events-auto absolute flex flex-col items-center justify-center gap-1 border-2 border-dashed',
        focusRing,
      ]"
      :style="boxOf(area)"
      :aria-label="
        t('dashboard.grid.addHereLabel', {
          column: area.x + 1,
          row: area.y + 1,
          w: area.w,
          h: area.h,
        })
      "
      @click="emit('addHere', area)"
    >
      <span
        class="bg-accent text-surface flex size-8 items-center justify-center rounded-full"
      >
        <Plus class="size-4" aria-hidden="true" />
      </span>
      <span class="text-body-sm font-bold">{{
        t('dashboard.grid.addHere')
      }}</span>
      <span class="text-body-sm text-ink-muted">{{
        t('dashboard.grid.addHereFree', { w: area.w, h: area.h })
      }}</span>
    </button>
  </div>
</template>
