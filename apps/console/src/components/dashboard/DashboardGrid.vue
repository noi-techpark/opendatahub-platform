<script setup lang="ts">
import { Settings2, Trash2 } from '@lucide/vue'
import {
  IconButton,
  ReorderList,
  SegmentedControl,
  Tag,
  WidgetFrame,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { GridItem, GridLayout } from 'grid-layout-plus'
import '../../assets/grid-layout.css'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { breakpointFor, cellsOf, readingOrder } from '../../dashboard/layout.ts'
import type { CellMap } from '../../dashboard/layout.ts'
import { hasOptions, isRisky, manifestById } from '../../dashboard/manifests.ts'
import { breakpoints, gridMargin, rowHeight } from '../../dashboard/types.ts'
import type { Breakpoint, Cell, PlacedWidget } from '../../dashboard/types.ts'
import GridSlots from './GridSlots.vue'
import WidgetHost from './WidgetHost.vue'

interface Item {
  i: string
  x: number
  y: number
  w: number
  h: number
}

const props = defineProps<{
  widgets: PlacedWidget[]
  editing: boolean
  /**
   * The widget being added: outlined and marked New. While it is there the other widgets are
   * locked, so Cancel, which takes the draft back to before it, loses no other change.
   */
  pendingId?: string
  /**
   * Keeps the breakpoint while a panel beside the grid narrows it: the person edits the layout
   * they opened, and the columns shrink instead.
   */
  holdBreakpoint?: boolean
  /** Offers "Add here" in the free areas of the grid. */
  offerSlots?: boolean
  /** Outlines the widgets of the webcomponent store and dims the rest. */
  highlightRisky?: boolean
}>()

const emit = defineEmits<{
  /** The grid placed widgets by pointer: the whole layout of the breakpoint. */
  commit: [breakpoint: Breakpoint, cells: CellMap]
  move: [breakpoint: Breakpoint, id: string, dx: number, dy: number]
  resize: [breakpoint: Breakpoint, id: string, dw: number, dh: number]
  reorder: [breakpoint: Breakpoint, id: string, to: number]
  setWidth: [id: string, w: 1 | 2]
  configure: [id: string]
  remove: [id: string]
  /** The breakpoint of the container changed, so the page can say which layout is being edited. */
  breakpoint: [breakpoint: Breakpoint]
  /** "Add here" in a free area of the grid. */
  addHere: [area: Cell]
}>()

const { t } = useMessages()
const text = useManifestText()

const wrapper = ref<HTMLElement>()
const breakpoint = ref<Breakpoint>('lg')
// The grid is drawn once its container has been measured, so a phone never sees the wide layout first.
const measured = ref(false)
const width = ref(0)
let observer: ResizeObserver | undefined

function follow() {
  if (props.holdBreakpoint) return
  const next = breakpointFor(width.value)
  if (next !== breakpoint.value) {
    breakpoint.value = next
    emit('breakpoint', next)
  }
}

onMounted(() => {
  if (!wrapper.value) return
  width.value = wrapper.value.clientWidth
  breakpoint.value = breakpointFor(width.value)
  measured.value = true
  emit('breakpoint', breakpoint.value)
  observer = new ResizeObserver((entries) => {
    width.value = entries[0]?.contentRect.width ?? 0
    follow()
  })
  observer.observe(wrapper.value)
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => props.holdBreakpoint, follow)

const cols = computed(() => breakpoints[breakpoint.value].cols)
const cells = computed(() => cellsOf(props.widgets, breakpoint.value))
const layout = ref<Item[]>([])
// Moving the element that has focus in the DOM drops its focus, and with it a widget picked up
// from the keyboard. So while focus is in the grid the items keep their order in the DOM, and are
// put in reading order again when focus leaves. Where focus is is read when the order is decided:
// a widget removed with the focus on it must not leave the order stale.
const focusInside = () =>
  !!wrapper.value &&
  document.activeElement !== document.body &&
  wrapper.value.contains(document.activeElement)

function arrange(keepOrder: boolean = focusInside()) {
  const reading = readingOrder(cells.value)
  const kept = layout.value
    .map((item) => item.i)
    .filter((id) => cells.value[id])
  const order = keepOrder
    ? [...kept, ...reading.filter((id) => !kept.includes(id))]
    : reading
  layout.value = order.map((id) => ({ i: id, ...cells.value[id]! }))
}

watch([() => props.widgets, breakpoint], () => arrange(), {
  immediate: true,
  deep: true,
})

function onFocusout(event: FocusEvent) {
  if (!wrapper.value?.contains(event.relatedTarget as Node | null)) {
    arrange(false)
  }
}

const byId = computed(
  () => new Map(props.widgets.map((widget) => [widget.id, widget])),
)
const manifestOf = (id: string) => manifestById(byId.value.get(id)?.type ?? '')
const titleOf = (id: string) => {
  const manifest = manifestOf(id)
  const widget = byId.value.get(id)
  if (!manifest || !widget) return t('dashboard.frame.unavailable')
  return widget.store?.title || text.label(manifest, widget)
}
const configurable = (id: string) => {
  const manifest = manifestOf(id)
  return !manifest || hasOptions(manifest)
}
const stacked = computed(() => breakpoint.value === 'xs')
const risky = (id: string) => {
  const widget = byId.value.get(id)
  return !!widget && isRisky(widget)
}
const locked = (id: string) => !!props.pendingId && id !== props.pendingId
const emphasis = (id: string) => [
  'relative h-full',
  id === props.pendingId ? 'rounded-control ring-accent/40 ring-4' : '',
  props.highlightRisky && risky(id)
    ? 'rounded-control ring-warning ring-4'
    : '',
  props.highlightRisky && !risky(id) ? 'opacity-40' : '',
  locked(id) && !props.highlightRisky ? 'opacity-60' : '',
]
const pointerEditing = computed(() => props.editing && !stacked.value)
const editable = (id: string) => props.editing && !locked(id)
// The phone's list edits every widget at once, so a pending widget is shown in the grid instead.
const listEditing = computed(
  () => props.editing && stacked.value && !props.pendingId,
)

function announcement(id: string): string {
  const cell = cells.value[id]!
  return t('dashboard.frame.position', {
    column: cell.x + 1,
    columns: cols.value,
    row: cell.y + 1,
    w: cell.w,
    h: cell.h,
  })
}

const sameCell = (a: Item | undefined, b: CellMap[string] | undefined) =>
  a?.x === b?.x && a?.y === b?.y && a?.w === b?.w && a?.h === b?.h

function commit() {
  const next: CellMap = Object.fromEntries(
    layout.value.map(({ i, x, y, w, h }) => [i, { x, y, w, h }]),
  )
  const moved = layout.value.some(
    (item) => !sameCell(item, cells.value[item.i]),
  )
  if (moved) emit('commit', breakpoint.value, next)
}

const MAX_FRAMES = 60

/**
 * Scrolls a widget to the middle of the view once the grid has put it at its cell: a new item is
 * drawn at the corner first and moved a few frames later, and a scroll before that aims there.
 */
function reveal(id: string) {
  let frames = 0
  const step = () => {
    const element = wrapper.value?.querySelector(
      `[data-widget-id="${CSS.escape(id)}"]`,
    )
    const cell = cells.value[id]
    const top =
      element && wrapper.value
        ? element.getBoundingClientRect().top -
          wrapper.value.getBoundingClientRect().top
        : undefined
    const placed =
      cell && top !== undefined
        ? Math.abs(top - (gridMargin + cell.y * (rowHeight + gridMargin))) < 2
        : false
    if (element && (placed || ++frames >= MAX_FRAMES)) {
      element.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (frames < MAX_FRAMES) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

defineExpose({ reveal })

const listItems = computed(() =>
  readingOrder(cells.value).map((id) => ({
    id,
    label: titleOf(id),
    description:
      cells.value[id]!.w === 2
        ? t('dashboard.phone.fullWidth')
        : t('dashboard.phone.halfWidth'),
  })),
)
</script>

<template>
  <div
    ref="wrapper"
    :data-breakpoint="breakpoint"
    :class="[
      // The same width in view and edit mode: the breakpoint is read from it, and a width that
      // changed on Customise would change the layout under the person's hands.
      'relative -m-4',
      editing && !stacked ? 'rounded-control bg-surface-sunken' : '',
    ]"
    @focusout="onFocusout"
  >
    <div v-if="listEditing" class="p-4">
      <p class="text-body-sm text-ink-muted mb-3">
        {{ t('dashboard.phone.note') }}
      </p>
      <ReorderList
        :items="listItems"
        :label="t('dashboard.phone.list')"
        :move-up-label="t('dashboard.phone.moveUp', { label: '{label}' })"
        :move-down-label="t('dashboard.phone.moveDown', { label: '{label}' })"
        :moved-text="
          t('dashboard.phone.moved', {
            label: '{label}',
            position: '{position}',
            total: '{total}',
          })
        "
        @move="(id, to) => emit('reorder', breakpoint, id, to)"
      >
        <template #actions="{ item }">
          <SegmentedControl
            :model-value="cells[item.id]!.w === 2 ? 'full' : 'half'"
            :options="[
              { value: 'half', label: t('dashboard.phone.half') },
              { value: 'full', label: t('dashboard.phone.full') },
            ]"
            size="sm"
            :aria-label="t('dashboard.phone.widthOf', { title: item.label })"
            @update:model-value="
              (value) => emit('setWidth', item.id, value === 'full' ? 2 : 1)
            "
          />
          <IconButton
            v-if="configurable(item.id)"
            :label="t('dashboard.frame.configure', { title: item.label })"
            size="md"
            @click="emit('configure', item.id)"
          >
            <Settings2 class="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            :label="t('dashboard.frame.remove', { title: item.label })"
            size="md"
            @click="emit('remove', item.id)"
          >
            <Trash2 class="size-4" aria-hidden="true" />
          </IconButton>
        </template>
      </ReorderList>
    </div>

    <GridLayout
      v-if="measured && !listEditing"
      :class="{ arranging: pointerEditing }"
      :layout="layout"
      :col-num="cols"
      :row-height="rowHeight"
      :margin="[gridMargin, gridMargin]"
      :is-draggable="pointerEditing"
      :is-resizable="pointerEditing"
      :vertical-compact="false"
      :use-css-transforms="true"
      :auto-size="true"
    >
      <GridItem
        v-for="item in layout"
        :key="item.i"
        :i="item.i"
        :x="item.x"
        :y="item.y"
        :w="item.w"
        :h="item.h"
        :min-w="breakpoint === 'lg' ? manifestOf(item.i)?.minSize.w : 1"
        :min-h="manifestOf(item.i)?.minSize.h"
        :max-w="manifestOf(item.i)?.maxSize?.w"
        :max-h="manifestOf(item.i)?.maxSize?.h"
        :is-draggable="pointerEditing && !locked(item.i)"
        :is-resizable="pointerEditing && !locked(item.i)"
        drag-allow-from=".widget-handle"
        drag-ignore-from=".no-drag"
        @moved="commit"
        @resized="commit"
      >
        <div
          :class="emphasis(item.i)"
          :data-widget-id="item.i"
          :data-risky="risky(item.i) || undefined"
          :data-locked="locked(item.i) || undefined"
          :inert="locked(item.i) || undefined"
        >
          <Tag
            v-if="item.i === pendingId"
            tone="dark"
            class="absolute -top-2.5 left-3 z-10"
            >{{ t('dashboard.grid.new') }}</Tag
          >
          <WidgetFrame
            :title="titleOf(item.i)"
            :variant="manifestOf(item.i)?.frame ?? 'card'"
            :editing="editable(item.i)"
            :configurable="configurable(item.i)"
            :handle-label="t('dashboard.frame.handle', { title: '{title}' })"
            :configure-label="
              t('dashboard.frame.configure', { title: '{title}' })
            "
            :remove-label="t('dashboard.frame.remove', { title: '{title}' })"
            :picked-up-text="t('dashboard.frame.pickedUp')"
            :dropped-text="t('dashboard.frame.dropped')"
            :announcement="announcement(item.i)"
            @move="(dx, dy) => emit('move', breakpoint, item.i, dx, dy)"
            @resize="(dw, dh) => emit('resize', breakpoint, item.i, dw, dh)"
            @configure="emit('configure', item.i)"
            @remove="emit('remove', item.i)"
          >
            <WidgetHost :widget="byId.get(item.i)!" :link-id="item.i" />
          </WidgetFrame>
        </div>
      </GridItem>
    </GridLayout>
    <GridSlots
      v-if="measured && offerSlots && editing && !stacked"
      :cells="cells"
      :cols="cols"
      :width="width"
      @add-here="(area) => emit('addHere', area)"
    />
  </div>
</template>

<style>
.vgl-layout {
  --vgl-placeholder-bg: rgb(var(--color-accent));
  --vgl-placeholder-opacity: 18%;
  --vgl-resizer-size: 18px;
  --vgl-resizer-border-color: rgb(var(--color-ink));
}
/* Cards are placed by transform from the corner of the grid: animated, they slide in on every load.
   They move with a transition only while the person arranges them. */
.vgl-layout:not(.arranging) > .vgl-item {
  transition: none;
}
.vgl-item--dragging {
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
}
.vgl-item__resizer {
  z-index: 2;
}
</style>
