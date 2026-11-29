<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { loadFlow } from '../../../flowdoc/index.ts'
import type { FlowRun } from '../../../composables/engine-types.ts'
import {
  useFlowRevision,
  useStepTypes,
} from '../../../composables/use-engine.ts'
import FlowCanvas from './FlowCanvas.vue'

const props = defineProps<{ run: FlowRun; selected: string }>()
defineEmits<{ select: [stepId: string] }>()

const { t } = useMessages()
const revision = useFlowRevision(
  () => props.run.flow,
  () => props.run.revision,
)
const types = useStepTypes()
const flow = computed(() =>
  revision.data.value ? loadFlow(revision.data.value.content) : undefined,
)
</script>

<template>
  <FlowCanvas
    v-if="flow"
    readonly
    :flow="flow"
    :step-types="types.data.value ?? []"
    :statuses="run.steps"
    :selected="selected"
    :label="
      t('backoffice.pipelines.flowEditor.executions.canvas', {
        flow: run.flow,
        revision: run.revision,
      })
    "
    @select="$emit('select', $event)"
  />
  <Alert
    v-else-if="revision.error.value"
    tone="warning"
    :title="t('backoffice.pipelines.canvas.noGraph.title')"
  >
    {{ t('backoffice.pipelines.canvas.noGraph.body') }}
  </Alert>
  <p v-else class="text-ink-muted text-body" role="status">
    {{ t('backoffice.pipelines.flowEditor.executions.loadingGraph') }}
  </p>
</template>
