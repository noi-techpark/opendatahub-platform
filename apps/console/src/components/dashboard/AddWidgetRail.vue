<script setup lang="ts">
import type { RailEdge, RailSide } from '../../ui/rail.ts'
import { onBeforeUnmount, onMounted, provide, ref, toRef } from 'vue'
import type { AddFlow } from '../../composables/use-add-flow.ts'
import type { Fact } from '../../dashboard/summary.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import RailDraft from './RailDraft.vue'
import RailList from './RailList.vue'
import RailProblem from './RailProblem.vue'
import { railPanelsKey } from './rail-context.ts'

const props = defineProps<{
  flow: AddFlow
  widgets: PlacedWidget[]
  full: boolean
  /** Where the panel goes: beside the dashboard, over its right edge, or as a bottom sheet. */
  side: RailSide
  /** The edge a side sheet over the dashboard stands at. */
  edge: RailEdge
  /** What the pin's tool said about its view, for the draft that came from it. */
  facts: Fact[]
}>()

const emit = defineEmits<{
  /** A widget was asked to be shown again. */
  show: [id: string]
  commit: []
}>()

const HEADING_ID = 'add-widget-rail-heading'
const draft = ref<InstanceType<typeof RailDraft>>()
const panel = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
provide(railPanelsKey, { panel, bar, edge: toRef(props, 'edge') })

/** Something open over the page that Escape closes first: a list, a menu, a dialog. */
const LAYER =
  '[role="listbox"], [role="menu"], [aria-modal="true"], [aria-expanded="true"]'

/**
 * Escape folds a draft into its bar and never drops it: Cancel and Close are the ways to take it
 * out. The list of widgets and a problem close. It acts only for focus inside the panel or its bar,
 * and never while a layer inside it (a select, a popover) is open: that layer takes the key.
 */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  const { target } = event
  if (!(target instanceof Node)) return
  const inside = panel.value?.contains(target) || bar.value?.contains(target)
  if (!inside) return
  if (target instanceof Element && target.closest(LAYER)) return
  if (props.flow.pending) {
    if (!props.flow.minimized) void draft.value?.minimize(true)
    return
  }
  props.flow.close()
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

function focusHeading() {
  document.getElementById(HEADING_ID)?.focus({ preventScroll: true })
}

/**
 * How far up from the bottom edge the panel reaches when it covers the dashboard: what the last
 * rows must clear. A sheet counts as tall as it may grow, because its content is still settling
 * when a widget is shown.
 */
function covered(): number {
  const shown = bar.value ?? (props.side === 'sheet' ? panel.value : null)
  if (!shown || getComputedStyle(shown).display === 'none') return 0
  const reach = window.innerHeight - shown.getBoundingClientRect().top
  const room = Number.parseFloat(getComputedStyle(shown).maxHeight)
  return Math.max(0, reach, Number.isFinite(room) ? room : 0)
}

defineExpose({ focusHeading, covered })
</script>

<template>
  <RailDraft
    v-if="flow.pending"
    ref="draft"
    :flow="flow"
    :pending="flow.pending"
    :widgets="widgets"
    :side="side"
    :facts="facts"
    :heading-id="HEADING_ID"
    @show="(id) => emit('show', id)"
    @commit="emit('commit')"
  />
  <RailProblem
    v-else-if="flow.problem"
    :flow="flow"
    :problem="flow.problem"
    :side="side"
    :heading-id="HEADING_ID"
  />
  <RailList
    v-else
    :flow="flow"
    :full="full"
    :side="side"
    :heading-id="HEADING_ID"
  />
</template>
