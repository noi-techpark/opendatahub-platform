<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { ChevronRight } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import type { StepStatus } from '../../../composables/engine-types.ts'
import { useStepIO } from '../../../composables/use-engine.ts'
import NodeIcon from '../canvas/NodeIcon.vue'
import type { CanvasNode } from '../canvas/types.ts'
import DataCard from './DataCard.vue'
import type { MapTarget } from './MapButton.vue'
import SchemaList from './SchemaList.vue'
import StepStatusTag from './StepStatusTag.vue'
import type { SchemaRow, ViewMode } from './schema.ts'

const props = defineProps<{
  node: CanvasNode
  // The run whose values are shown; empty when none is selected.
  runId: string
  status?: StepStatus
  mode: ViewMode
  mappable: boolean
  targets: MapTarget[]
  canDownload: boolean
  direct: boolean
}>()
const emit = defineEmits<{ map: [path: string, input: string] }>()

const { t } = useMessages()
const id = useId()
const open = ref(props.direct)

const ran = computed(
  () =>
    props.runId !== '' &&
    props.status !== undefined &&
    !['pending', 'queued', 'skipped'].includes(props.status),
)
const io = useStepIO(
  () => props.runId,
  () => props.node.id,
  () => open.value && ran.value,
)
const values = computed(() => io.data.value?.outputs ?? {})
const hasValues = computed(() => Object.keys(values.value).length > 0)

const declared = computed<SchemaRow[]>(() =>
  props.node.outputs.map((port) => ({
    path: `steps.${props.node.id}.outputs.${port.name}`,
    name: port.label,
    type: port.type ?? '',
    depth: 0,
    ...(port.description ? { description: port.description } : {}),
    ...(port.undeclared ? { undeclared: true } : {}),
  })),
)
</script>

<template>
  <section
    class="border-line rounded-control flex flex-col gap-2 border"
    :data-input-step="node.id"
  >
    <h4 class="text-body-sm m-0">
      <button
        type="button"
        class="hover:bg-surface-muted rounded-control flex w-full items-center gap-2 px-2 py-1.5 text-left"
        :aria-expanded="open"
        :aria-controls="`${id}-body`"
        @click="open = !open"
      >
        <ChevronRight
          class="size-3 shrink-0 transition-transform"
          :class="open ? 'rotate-90' : ''"
          aria-hidden="true"
        />
        <NodeIcon :area="node.area" :size="12" />
        <span class="min-w-0 flex-1 truncate font-semibold">{{
          node.heading
        }}</span>
        <StepStatusTag v-if="ran && status" :status="status" />
        <span v-if="direct" class="text-ink-muted text-caption">{{
          t('backoffice.pipelines.ndv.input.previous')
        }}</span>
      </button>
    </h4>
    <div v-show="open" :id="`${id}-body`" class="flex flex-col gap-2 px-2 pb-2">
      <p
        v-if="io.isPending.value && ran && open"
        class="text-ink-muted text-caption"
        role="status"
      >
        {{ t('backoffice.pipelines.ndv.loadingOutputs') }}
      </p>
      <p
        v-else-if="io.error.value"
        class="text-danger text-caption"
        role="alert"
      >
        {{ errorText(io.error.value, t) }}
      </p>
      <template v-else-if="hasValues">
        <DataCard
          v-for="(value, name) in values"
          :key="name"
          :name="String(name)"
          :value="value"
          :mode="mode"
          :run-id="runId"
          :step-id="node.id"
          side="output"
          :can-download="canDownload"
          :path="mappable ? `steps.${node.id}.outputs.${name}` : ''"
          :targets="targets"
          @map="(path, input) => emit('map', path, input)"
        />
      </template>
      <template v-else>
        <p v-if="runId" class="text-ink-muted text-caption">
          {{
            ran
              ? t('backoffice.pipelines.ndv.input.noOutputs')
              : t('backoffice.pipelines.ndv.input.notRun')
          }}
          {{ t('backoffice.pipelines.ndv.input.declaredFollow') }}
        </p>
        <p v-else class="text-ink-muted text-caption">
          {{ t('backoffice.pipelines.ndv.input.noRun') }}
        </p>
        <SchemaList
          v-if="declared.length"
          :rows="declared"
          :mappable="mappable"
          :targets="targets"
          :label="
            t('backoffice.pipelines.ndv.input.declaredOf', { id: node.id })
          "
          @map="(path, input) => emit('map', path, input)"
        />
        <p v-else class="text-ink-muted text-caption">
          {{ t('backoffice.pipelines.ndv.input.noDeclared') }}
        </p>
      </template>
    </div>
  </section>
</template>
