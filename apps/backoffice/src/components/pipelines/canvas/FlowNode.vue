<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, inject } from 'vue'
import { Handle, Position } from '@xyflow/vue'
import { canvasKey } from './context.ts'
import NodeIcon from './NodeIcon.vue'
import SocketGlyph from './SocketGlyph.vue'
import {
  IN_HANDLE,
  OUT_HANDLE,
  describeCondition,
  inHandle,
  outHandle,
  subline,
} from './model.ts'
import { typeWords } from './type-style.ts'
import type { CanvasNode, CanvasPort } from './types.ts'

const props = defineProps<{ id: string; data: CanvasNode; selected: boolean }>()
const context = inject(canvasKey)
const { t } = useMessages()

const editable = computed(() => context?.editable.value ?? false)
const status = computed(() => props.data.run?.status)
const statusText = computed(() =>
  status.value ? t(`backoffice.pipelines.status.step.${status.value}`) : '',
)
const whenText = computed(() =>
  props.data.when.map((item) => describeCondition(t, item)).join('; '),
)
const stopIfText = computed(() =>
  props.data.stopIf.map((item) => describeCondition(t, item)).join('; '),
)
const items = computed(() => props.data.run?.items)
const chips = computed(
  () =>
    props.data.when.length > 0 ||
    props.data.stopIf.length > 0 ||
    props.data.finally ||
    props.data.forEach !== undefined,
)
const moreLabel = computed(() => {
  if (props.data.expanded) {
    return t('backoffice.pipelines.canvas.node.showFewer')
  }
  return t('backoffice.pipelines.canvas.node.showMore', {
    count: props.data.hidden,
  })
})
const moreName = computed(() =>
  t('backoffice.pipelines.canvas.node.moreSockets', {
    label: moreLabel.value,
    id: props.id,
  }),
)

function openMenu(event: MouseEvent) {
  context?.openMenu(props.id, event.currentTarget as HTMLElement)
}

function socketName(port: CanvasPort, side: 'in' | 'out') {
  return t(
    side === 'in'
      ? 'backoffice.pipelines.canvas.node.socketIn'
      : 'backoffice.pipelines.canvas.node.socketOut',
    { label: port.label, kind: typeWords(t, port.type) },
  )
}
</script>

<template>
  <div
    class="flow-node bg-surface text-ink rounded-control group relative flex h-full w-full flex-col border"
    :class="[
      selected ? 'is-selected' : '',
      data.finally ? 'is-finally' : '',
      data.forEach ? 'is-stacked' : '',
      data.problems ? 'has-problems' : '',
      status ? `status-${status}` : '',
    ]"
    :data-step="id"
    :data-status="status"
  >
    <header class="flow-head flex items-center gap-3 px-4">
      <Handle
        :id="IN_HANDLE"
        aria-hidden="true"
        type="target"
        :position="Position.Left"
        class="flow-handle flow-handle-order"
        :is-connectable-start="false"
        :title="t('backoffice.pipelines.canvas.node.runsAfter')"
      >
        <SocketGlyph order :size="12" />
      </Handle>
      <Handle
        :id="OUT_HANDLE"
        aria-hidden="true"
        type="source"
        :position="Position.Right"
        class="flow-handle flow-handle-order"
        :is-connectable-end="false"
        :title="t('backoffice.pipelines.canvas.node.then')"
      >
        <SocketGlyph order :size="12" />
      </Handle>
      <NodeIcon :area="data.area" />
      <div class="flex min-w-0 flex-1 flex-col leading-tight">
        <span
          class="flow-heading text-ui truncate font-bold"
          :title="data.heading"
        >
          {{ data.heading }}
        </span>
        <span
          class="text-ink-muted text-caption truncate font-mono"
          :title="id"
        >
          {{ id }}
        </span>
        <span
          v-if="!data.known && !editable"
          class="text-ink-muted text-caption"
        >
          {{ t('backoffice.pipelines.canvas.node.notInRegistry') }}
        </span>
      </div>
      <span
        v-if="status"
        class="flow-status"
        :title="statusText"
        data-testid="node-status"
      >
        <svg
          v-if="status === 'succeeded'"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
        <svg
          v-else-if="status === 'failed'"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="m4 4 8 8M12 4l-8 8" />
        </svg>
        <svg
          v-else
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="5" />
          <path d="M8 5.5V8l1.7 1.2" />
        </svg>
        <span class="sr-only">{{ statusText }}</span>
      </span>
      <span
        v-if="data.problems"
        class="flow-problems"
        data-testid="node-problems"
        aria-hidden="true"
        :title="
          data.problems === 1
            ? t('backoffice.pipelines.canvas.node.problemTitleOne')
            : t('backoffice.pipelines.canvas.node.problemTitle', {
                count: data.problems,
              })
        "
      >
        {{ data.problems }}
      </span>
      <span v-if="chips" class="flow-chips">
        <span
          v-if="data.finally"
          class="flow-badge flow-badge-finally"
          data-testid="finally-badge"
          :title="t('backoffice.pipelines.canvas.node.finally')"
        >
          {{ t('backoffice.pipelines.canvas.node.finallyBadge') }}
        </span>
        <span
          v-if="data.forEach"
          class="flow-badge flow-badge-each"
          data-testid="foreach-badge"
          :title="
            t('backoffice.pipelines.canvas.node.forEachTitle', {
              as: data.forEach.as,
              parallel: data.forEach.maxParallel,
              max: data.forEach.maxItems,
            })
          "
        >
          {{
            items !== undefined
              ? t('backoffice.pipelines.canvas.node.forEachBadgeItems', {
                  items,
                  as: data.forEach.as,
                })
              : t('backoffice.pipelines.canvas.node.forEachBadge', {
                  as: data.forEach.as,
                })
          }}
          <span class="sr-only">{{
            t('backoffice.pipelines.canvas.node.forEachSr', {
              parallel: data.forEach.maxParallel,
              max: data.forEach.maxItems,
            })
          }}</span>
        </span>
        <span v-if="data.when.length" class="flow-badge" :title="whenText">
          {{
            t('backoffice.pipelines.canvas.node.whenBadge', {
              count: data.when.length,
            })
          }}
          <span class="sr-only">: {{ whenText }}</span>
        </span>
        <span
          v-if="data.stopIf.length"
          class="flow-badge flow-badge-stop"
          :title="stopIfText"
        >
          {{
            t('backoffice.pipelines.canvas.node.stopBadge', {
              count: data.stopIf.length,
            })
          }}
          <span class="sr-only">: {{ stopIfText }}</span>
        </span>
      </span>
    </header>
    <div
      class="flow-rows flex min-h-0 flex-1 flex-col"
      data-testid="node-sockets"
    >
      <div
        v-for="(row, index) in data.rows"
        :key="index"
        class="flow-row grid grid-cols-2 gap-2"
        :style="{ height: `${row.height}px` }"
      >
        <div
          v-if="row.input"
          class="socket-cell socket-cell-in"
          :data-input="row.input.name"
          :data-wired="row.input.wired ? 'true' : undefined"
        >
          <Handle
            :id="inHandle(row.input.name)"
            type="target"
            :position="Position.Left"
            class="flow-handle flow-handle-socket"
            :is-connectable-start="false"
            aria-hidden="true"
            :title="socketName(row.input, 'in')"
            :data-type="row.input.type"
          >
            <SocketGlyph
              :type="row.input.type"
              :filled="row.input.wired || row.input.set"
              :size="14"
            />
          </Handle>
          <span class="socket-text">
            <span
              class="socket-label truncate"
              :class="
                row.input.required && !row.input.set && !row.input.default
                  ? 'is-needed'
                  : ''
              "
              :title="row.input.help || row.input.label"
            >
              {{ row.input.label }}
            </span>
            <span
              v-if="subline(t, row.input)"
              class="socket-sub truncate"
              :class="row.input.set ? '' : 'is-default'"
              :title="subline(t, row.input)"
            >
              {{ subline(t, row.input) }}
            </span>
          </span>
        </div>
        <span v-else />
        <div
          v-if="row.output"
          class="socket-cell socket-cell-out"
          :data-output="row.output.name"
        >
          <span class="socket-text socket-text-out">
            <span
              class="socket-label truncate"
              :title="row.output.help || row.output.label"
            >
              {{ row.output.label }}
            </span>
          </span>
          <Handle
            :id="outHandle(row.output.name)"
            type="source"
            :position="Position.Right"
            class="flow-handle flow-handle-socket"
            :is-connectable-end="false"
            aria-hidden="true"
            :title="socketName(row.output, 'out')"
            :data-type="row.output.type"
          >
            <SocketGlyph :type="row.output.type" :size="14" />
          </Handle>
        </div>
      </div>
      <button
        v-if="data.hidden > 0"
        type="button"
        class="nodrag nopan more-sockets"
        :aria-expanded="data.expanded"
        :aria-label="moreName"
        data-testid="more-sockets"
        @click.stop="context?.toggleSockets(id)"
      >
        {{ moreLabel }}
      </button>
    </div>
    <div class="flow-toolbar nodrag nopan">
      <div class="flow-toolbar-bar">
        <button
          type="button"
          class="flow-tool"
          :tabindex="selected ? 0 : -1"
          :aria-label="
            t('backoffice.pipelines.canvas.node.openDetails', { id })
          "
          :title="t('backoffice.pipelines.canvas.node.openTitle')"
          @click.stop="context?.openDetails(id)"
        >
          <svg
            viewBox="0 0 16 16"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9.5 2.5h4v4M13.5 2.5 8 8M6.5 3.5h-3v9h9v-3" />
          </svg>
        </button>
        <button
          v-if="editable"
          type="button"
          class="flow-tool flow-tool-danger"
          :tabindex="selected ? 0 : -1"
          :aria-label="
            t('backoffice.pipelines.canvas.node.deleteLabel', { id })
          "
          :title="t('backoffice.pipelines.canvas.node.deleteTitle')"
          @click.stop="context?.askDelete(id)"
        >
          <svg
            viewBox="0 0 16 16"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" />
          </svg>
        </button>
        <button
          v-if="editable"
          type="button"
          class="flow-tool node-menu-button"
          :tabindex="selected ? 0 : -1"
          aria-haspopup="menu"
          :aria-label="
            t('backoffice.pipelines.canvas.menu.label', { step: id })
          "
          :title="t('backoffice.pipelines.canvas.node.moreActions')"
          @click.stop="openMenu"
        >
          <svg
            viewBox="0 0 16 16"
            width="15"
            height="15"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </button>
      </div>
    </div>
    <button
      v-if="editable"
      type="button"
      class="nodrag nopan add-after-button"
      :tabindex="selected ? 0 : -1"
      :aria-label="t('backoffice.pipelines.canvas.node.addAfter', { id })"
      @click.stop="context?.askAdd(id)"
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
.flow-node {
  border-color: rgb(var(--color-line-strong));
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
}

.flow-head {
  height: 60px;
  flex-shrink: 0;
  border-bottom: 1px solid rgb(var(--color-line));
}

.flow-rows {
  padding-top: 4px;
  padding-bottom: 4px;
}

.flow-row {
  align-items: center;
}

.socket-cell {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.5rem;
}

.socket-cell-in {
  padding-left: 1.25rem;
}

.socket-cell-out {
  justify-content: flex-end;
  padding-right: 1.25rem;
}

.socket-text {
  display: flex;
  min-width: 0;
  flex-direction: column;
  line-height: 1.15;
}

.socket-text-out {
  align-items: flex-end;
}

.socket-label {
  font-size: 0.875rem;
  font-weight: 600;
}

.socket-label.is-needed::after {
  content: ' *';
  color: rgb(var(--color-danger));
}

.socket-sub {
  font-size: 0.75rem;
  color: rgb(var(--color-ink-muted));
}

.socket-sub.is-default {
  font-style: italic;
}

.more-sockets {
  margin: 2px 1.25rem 0;
  align-self: flex-start;
  border-radius: 9999px;
  border: 1px solid rgb(var(--color-line));
  background: rgb(var(--color-surface-muted));
  padding: 0 0.625rem;
  font-size: 0.75rem;
  line-height: 1.375rem;
  color: rgb(var(--color-accent-strong));
}

.more-sockets:hover,
.more-sockets:focus-visible {
  border-color: rgb(var(--color-accent));
  background: rgb(var(--color-accent) / 0.12);
}

.flow-node.is-finally {
  border-left-width: 6px;
  border-style: solid;
  background: rgb(var(--color-surface-muted));
}

.flow-node.is-stacked {
  box-shadow:
    5px 5px 0 -1px rgb(var(--color-surface)),
    5px 5px 0 0 rgb(var(--color-line-strong)),
    10px 10px 0 -1px rgb(var(--color-surface)),
    10px 10px 0 0 rgb(var(--color-line-strong));
}

.flow-node.is-selected {
  outline: 2px solid rgb(var(--color-accent));
  outline-offset: 2px;
}

.flow-node.has-problems {
  border-color: rgb(var(--color-danger));
}

.flow-node.status-succeeded {
  border-color: rgb(var(--color-success));
  border-width: 2px;
}

.flow-node.status-waiting,
.flow-node.status-cancelled {
  border-color: rgb(var(--color-warning));
}

.flow-node.status-failed {
  border-color: rgb(var(--color-danger));
  border-width: 2px;
}

.flow-node.status-running,
.flow-node.status-queued {
  border-color: rgb(var(--color-chart-3));
  border-width: 2px;
}

.flow-node.status-skipped,
.flow-node.status-pending {
  border-style: dashed;
  color: rgb(var(--color-ink-muted));
}

.flow-status {
  display: inline-flex;
  width: 1.5rem;
  height: 1.5rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: rgb(var(--color-surface-muted));
  color: rgb(var(--color-ink-muted));
}

.status-succeeded .flow-status {
  background: rgb(var(--color-success-soft));
  color: rgb(var(--color-success));
}

.status-failed .flow-status {
  background: rgb(var(--color-danger-soft));
  color: rgb(var(--color-danger));
}

.status-running .flow-status,
.status-queued .flow-status {
  background: rgb(var(--color-surface-muted));
  color: rgb(var(--color-chart-3));
}

.flow-chips {
  position: absolute;
  left: 0.75rem;
  bottom: -0.8rem;
  display: flex;
  gap: 0.25rem;
}

.flow-badge {
  white-space: nowrap;
  border: 1px solid rgb(var(--color-line));
  border-radius: 9999px;
  background: rgb(var(--color-surface));
  padding: 0 0.5rem;
  font-size: 0.6875rem;
  line-height: 1.25rem;
  color: rgb(var(--color-ink-muted));
}

.flow-badge-finally {
  background: rgb(var(--color-surface-muted));
  color: rgb(var(--color-chart-3));
}

.flow-badge-each {
  background: rgb(var(--color-success-soft));
  color: rgb(var(--color-success));
}

.flow-badge-stop {
  background: rgb(var(--color-warning-soft));
  color: rgb(var(--color-warning));
}

.flow-problems {
  position: absolute;
  top: -0.5rem;
  right: -0.5rem;
  display: inline-flex;
  min-width: 1.25rem;
  height: 1.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: rgb(var(--color-danger));
  padding: 0 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: rgb(var(--color-surface));
}

.flow-toolbar {
  position: absolute;
  top: -2.25rem;
  right: 0;
  height: 2.25rem;
  display: none;
  align-items: flex-start;
}

.group:hover .flow-toolbar,
.group:focus-within .flow-toolbar,
.is-selected .flow-toolbar {
  display: flex;
}

.flow-toolbar-bar {
  display: flex;
  gap: 0.125rem;
  border: 1px solid rgb(var(--color-line));
  border-radius: 0.5rem;
  background: rgb(var(--color-surface));
  padding: 0.125rem;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
}

.flow-tool {
  display: inline-flex;
  width: 1.75rem;
  height: 1.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  color: rgb(var(--color-ink-muted));
}

.flow-tool:hover,
.flow-tool:focus-visible {
  background: rgb(var(--color-accent) / 0.12);
  color: rgb(var(--color-ink));
}

.flow-tool-danger:hover,
.flow-tool-danger:focus-visible {
  background: rgb(var(--color-danger-soft));
  color: rgb(var(--color-danger));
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

.flow-handle {
  display: flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  cursor: crosshair;
}

.flow-handle-order {
  top: 30px;
  width: 16px;
  height: 16px;
}

.flow-handle :deep(.socket-glyph) {
  pointer-events: none;
  transition: transform 80ms ease-out;
}

.flow-handle:hover :deep(.socket-glyph),
.flow-handle.connectingto :deep(.socket-glyph),
.flow-handle.valid :deep(.socket-glyph) {
  transform: scale(1.35);
}

.flow-handle.connectingto:not(.valid) {
  opacity: 0.35;
}
</style>
