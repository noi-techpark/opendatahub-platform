<script setup lang="ts">
import { Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import { isNotFound } from '../../../api/result.ts'
import { useScript } from '../../../composables/use-engine.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import PaneTabs from '../flowedit/PaneTabs.vue'
import ScriptSection from '../flowedit/ScriptSection.vue'
import { scriptName } from '../canvas/model.ts'
import { StepForm, type MappedProblem } from '../forms/index.ts'
import { stepRecord } from '../forms/references.ts'
import ScriptShape from './ScriptShape.vue'

const props = defineProps<{
  flow: FlowDoc
  stepId: string
  stepTypes: StepType[]
  scripts: string[]
  problems: MappedProblem[]
  locked: boolean
  canAuthor: boolean
  flowName: string
}>()
const emit = defineEmits<{
  'update:flow': [flow: FlowDoc]
  rewire: [name: string]
}>()

const { t } = useMessages()

const step = computed(() => stepRecord(props.flow, props.stepId))
const isScript = computed(() => step.value?.kind === 'script')
const uses = computed(() => String(step.value?.uses ?? ''))
const tab = ref('parameters')
const showShape = ref(false)
const tabs = computed(() => [
  { id: 'parameters', label: t('backoffice.pipelines.ndv.params.parameters') },
  { id: 'script', label: t('backoffice.pipelines.ndv.params.script') },
])

watch(
  () => props.stepId,
  () => {
    tab.value = 'parameters'
    showShape.value = false
  },
)

// A step whose script does not exist yet opens on the starter to write it.
const script = useScript(
  () => scriptName(uses.value),
  () => isScript.value,
)
watch(
  () => script.error.value,
  (error) => {
    if (error !== null && isNotFound(error) && props.canAuthor)
      tab.value = 'script'
  },
  { immediate: true },
)
</script>

<template>
  <section
    class="flex h-full min-h-0 flex-col"
    aria-labelledby="ndv-params-title"
    data-testid="ndv-params"
  >
    <div class="border-line border-b px-3 py-2">
      <h3
        id="ndv-params-title"
        class="text-body-sm font-bold uppercase tracking-wide"
      >
        {{ t('backoffice.pipelines.ndv.params.title') }}
      </h3>
    </div>
    <PaneTabs
      v-if="isScript"
      v-model="tab"
      :label="t('backoffice.pipelines.ndv.params.tabs')"
      id-base="ndv-params"
      :tabs="tabs"
    />
    <div
      :id="isScript ? `ndv-params-panel-${tab}` : undefined"
      :role="isScript ? 'tabpanel' : undefined"
      :aria-labelledby="isScript ? `ndv-params-tab-${tab}` : undefined"
      class="flex min-h-0 flex-1 flex-col"
    >
      <div
        v-if="!isScript || tab === 'parameters'"
        class="min-h-0 flex-1 overflow-y-auto p-4"
      >
        <p v-if="!canAuthor" class="text-ink-muted text-body-sm mb-3">
          {{ t('backoffice.pipelines.ndv.params.readOnly') }}
        </p>
        <fieldset :disabled="locked" class="min-w-0">
          <StepForm
            :key="stepId"
            :flow="flow"
            :step-id="stepId"
            :step-types="stepTypes"
            :scripts="scripts"
            :problems="problems"
            @update:flow="emit('update:flow', $event)"
          />
        </fieldset>
      </div>
      <div v-else class="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div class="flex items-center justify-between gap-2">
          <p class="text-ink-muted text-body-sm">
            {{ t('backoffice.pipelines.ndv.params.shapeHint') }}
          </p>
          <Checkbox
            v-model="showShape"
            :label="t('backoffice.pipelines.ndv.params.showShape')"
            :emphasize-checked="false"
            data-testid="script-shape-toggle"
          />
        </div>
        <ScriptShape v-if="showShape" :flow="flow" :step-id="stepId" />
        <ScriptSection
          :key="scriptName(uses)"
          :uses="uses"
          :read-only="!canAuthor || locked"
          :flow-name="flowName"
          :step-id="stepId"
          fill
          @rewire="emit('rewire', $event)"
        />
      </div>
    </div>
  </section>
</template>
