<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, inject } from 'vue'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/vue'
import { canvasKey } from './context.ts'

const props = defineProps<EdgeProps>()
const context = inject(canvasKey)
const { t } = useMessages()

const geometry = computed(() =>
  getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
  }),
)
const removable = computed(
  () => (context?.editable.value ?? false) && props.selectable !== false,
)
const shown = computed(
  () => context?.hoveredEdge.value === props.id || Boolean(props.selected),
)
const name = computed(() => {
  const data = (props.data ?? {}) as {
    from?: string
    to?: string
    output?: string
    input?: string
  }
  const from = data.from ?? props.source
  const to = data.to ?? props.target
  if (data.output && data.input) {
    return t('backoffice.pipelines.canvas.edge.disconnectSockets', {
      from,
      output: data.output,
      to,
      input: data.input,
    })
  }
  return t('backoffice.pipelines.canvas.edge.disconnect', { from, to })
})
</script>

<template>
  <BaseEdge
    :id="id"
    :path="geometry[0]"
    :label-x="geometry[1]"
    :label-y="geometry[2]"
    :marker-end="markerEnd"
    :marker-start="markerStart"
    :style="style"
    :interaction-width="interactionWidth"
  />
  <EdgeLabelRenderer v-if="removable && shown">
    <button
      type="button"
      class="edge-remove nodrag nopan"
      :style="{
        transform: `translate(-50%, -50%) translate(${geometry[1]}px, ${geometry[2]}px)`,
      }"
      :aria-label="name"
      :data-edge="id"
      @click.stop="context?.removeEdge(id)"
      @mouseenter="context?.hoverEdge(id)"
      @mouseleave="context?.hoverEdge('')"
    >
      <svg
        viewBox="0 0 12 12"
        width="10"
        height="10"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M2 2l8 8M10 2l-8 8" />
      </svg>
    </button>
  </EdgeLabelRenderer>
</template>

<style>
.edge-remove {
  position: absolute;
  display: inline-flex;
  width: 1.25rem;
  height: 1.25rem;
  align-items: center;
  justify-content: center;
  border: 1px solid rgb(var(--color-danger));
  border-radius: 9999px;
  background: rgb(var(--color-surface));
  color: rgb(var(--color-danger));
  pointer-events: all;
}

.edge-remove:hover,
.edge-remove:focus-visible {
  background: rgb(var(--color-danger));
  color: rgb(var(--color-surface));
}
</style>
