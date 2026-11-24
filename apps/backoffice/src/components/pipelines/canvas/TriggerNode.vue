<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, inject } from 'vue'
import { Handle, Position } from '@xyflow/vue'
import { canvasKey } from './context.ts'
import NodeIcon from './NodeIcon.vue'
import { OUT_HANDLE } from './model.ts'
import type { CanvasTrigger } from './types.ts'

const props = defineProps<{
  id: string
  data: CanvasTrigger
  selected: boolean
}>()
const context = inject(canvasKey)
const { t } = useMessages()
const editable = computed(() => context?.editable.value ?? false)
const summary = computed(() =>
  props.data.empty
    ? t('backoffice.pipelines.canvas.trigger.nothing')
    : props.data.lines.join('; '),
)
</script>

<template>
  <div
    class="trigger-node bg-surface text-ink group relative flex h-full w-full items-center gap-3 border px-3"
    :class="selected ? 'is-selected' : ''"
    data-testid="trigger-node"
  >
    <NodeIcon area="trigger" />
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="text-ui truncate font-bold">{{
        t('backoffice.pipelines.canvas.trigger.title')
      }}</span>
      <span class="text-ink-muted text-body line-clamp-2" :title="summary">
        {{ data.empty ? summary : data.lines[0] }}
      </span>
      <span
        v-if="data.lines.length > 1"
        class="text-ink-muted text-body truncate"
        :title="summary"
      >
        {{
          t('backoffice.pipelines.canvas.trigger.more', {
            count: data.lines.length - 1,
          })
        }}
      </span>
    </div>
    <Handle
      :id="OUT_HANDLE"
      aria-hidden="true"
      type="source"
      :position="Position.Right"
      class="trigger-handle"
      :is-connectable-end="false"
      :connectable="false"
    />
    <button
      v-if="editable"
      type="button"
      class="nodrag nopan add-after-button"
      :tabindex="selected ? 0 : -1"
      :aria-label="t('backoffice.pipelines.canvas.trigger.addFirst')"
      @click.stop="context?.askAdd(props.id)"
    >
      <svg
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M8 3v10M3 8h10" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.trigger-node {
  border-color: rgb(var(--color-warning));
  border-width: 2px;
  border-radius: 2.25rem 0.75rem 0.75rem 2.25rem;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
}

.trigger-node.is-selected {
  outline: 2px solid rgb(var(--color-accent));
  outline-offset: 2px;
}

.trigger-handle {
  width: 12px;
  height: 12px;
  border: 2px solid rgb(var(--color-warning));
  background: rgb(var(--color-surface));
}

.add-after-button {
  position: absolute;
  top: 50%;
  right: -2.5rem;
  display: none;
  width: 1.75rem;
  height: 1.75rem;
  transform: translateY(-50%);
  align-items: center;
  justify-content: center;
  border: 1px solid rgb(var(--color-line-strong));
  border-radius: 0.375rem;
  background: rgb(var(--color-surface));
  color: rgb(var(--color-ink));
}

.add-after-button::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: -0.5rem;
  width: 0.5rem;
}

.group:hover .add-after-button,
.group:focus-within .add-after-button,
.is-selected .add-after-button {
  display: inline-flex;
}

.add-after-button:hover,
.add-after-button:focus-visible {
  border-color: rgb(var(--color-accent));
  background: rgb(var(--color-accent) / 0.12);
}
</style>
