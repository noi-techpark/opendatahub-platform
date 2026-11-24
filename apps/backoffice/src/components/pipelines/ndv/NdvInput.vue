<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import type { FlowRun, StepType } from '../../../composables/engine-types.ts'
import type { CanvasModel } from '../canvas/types.ts'
import { chipText } from '../forms/reference-words.ts'
import { groupCandidates, referenceCandidates } from '../forms/references.ts'
import InputStepSection from './InputStepSection.vue'
import type { MapTarget } from './MapButton.vue'
import SchemaList from './SchemaList.vue'
import ViewToggle from './ViewToggle.vue'
import type { SchemaRow, ViewMode } from './schema.ts'

const props = defineProps<{
  flow: FlowDoc
  stepId: string
  stepTypes: StepType[]
  model: CanvasModel
  run?: FlowRun
  canDownload: boolean
  mappable: boolean
  targets: MapTarget[]
}>()
const emit = defineEmits<{ map: [path: string, input: string] }>()

const { t } = useMessages()
const mode = ref<ViewMode>('schema')

const direct = computed(() => props.flow.graph.dependencies(props.stepId))
const upstream = computed(() => {
  const ancestors = props.flow.graph.ancestors(props.stepId)
  const ids = [
    ...direct.value,
    ...ancestors.filter((id) => !direct.value.includes(id)),
  ]
  return ids.flatMap((id) => {
    const node = props.model.nodes.find((candidate) => candidate.id === id)
    return node ? [node] : []
  })
})

const flowGroups = computed(() =>
  groupCandidates(
    referenceCandidates(props.flow, props.stepId, props.stepTypes),
    t,
  )
    .filter((group) => group.group !== 'upstream' && group.group !== 'other')
    .map((group) => ({
      label: group.label,
      rows: group.items.map((item): SchemaRow => ({
        path: item.path,
        name: chipText(item.path, t),
        type: item.type === 'any' ? '' : item.type,
        depth: 0,
      })),
    })),
)

function statusOf(id: string) {
  return props.run?.steps.find((step) => step.stepId === id)?.status
}
</script>

<template>
  <section
    class="flex h-full min-h-0 flex-col"
    aria-labelledby="ndv-input-title"
    data-testid="ndv-input"
  >
    <div
      class="border-line flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
    >
      <h3
        id="ndv-input-title"
        class="text-body-sm font-bold uppercase tracking-wide"
      >
        {{ t('backoffice.pipelines.ndv.input.title') }}
      </h3>
      <ViewToggle
        v-model="mode"
        :label="t('backoffice.pipelines.ndv.input.view')"
      />
    </div>
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <p class="text-ink-muted text-caption" data-testid="ndv-input-source">
        <template v-if="run">
          {{
            t('backoffice.pipelines.ndv.input.fromRun', {
              id: run.id.slice(0, 8),
            })
          }}
          {{ t('backoffice.pipelines.ndv.input.drag') }}
        </template>
        <template v-else>
          {{ t('backoffice.pipelines.ndv.input.noRunSelected') }}
          {{ t('backoffice.pipelines.ndv.input.drag') }}
        </template>
      </p>
      <p v-if="!upstream.length" class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.ndv.input.startsFromFlow') }}
      </p>
      <InputStepSection
        v-for="node in upstream"
        :key="node.id"
        :node="node"
        :run-id="run?.id ?? ''"
        :status="statusOf(node.id)"
        :mode="mode"
        :mappable="mappable"
        :targets="targets"
        :can-download="canDownload"
        :direct="direct.includes(node.id)"
        @map="(path, input) => emit('map', path, input)"
      />
      <section
        v-for="group in flowGroups"
        :key="group.label"
        class="flex flex-col gap-1"
        :aria-label="group.label"
        data-testid="ndv-flow-group"
      >
        <h4
          class="text-ink-muted text-caption font-bold uppercase tracking-wide"
        >
          {{ group.label }}
        </h4>
        <SchemaList
          :rows="group.rows"
          :mappable="mappable"
          :targets="targets"
          :label="group.label"
          @map="(path, input) => emit('map', path, input)"
        />
      </section>
    </div>
  </section>
</template>
