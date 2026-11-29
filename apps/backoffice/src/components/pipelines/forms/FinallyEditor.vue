<script setup lang="ts">
import { Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { setFinally, type FlowDoc } from '../../../flowdoc/index.ts'
import { problemsAt, type MappedProblem } from './problems.ts'
import { stepRecord } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    problems?: MappedProblem[]
  }>(),
  { problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))

const enabled = computed(
  () => stepRecord(props.flow, props.stepId)?.finally === true,
)
const finallyProblems = computed(() =>
  problemsAt(props.problems, props.stepId, 'finally'),
)

function toggle(on: boolean) {
  edits.apply('finally', () => setFinally(props.flow, props.stepId, on))
}
</script>

<template>
  <fieldset class="flex flex-col gap-2" data-section="finally">
    <legend class="text-body-lg mb-1 font-bold">
      {{ t('backoffice.pipelines.forms.finally.title') }}
    </legend>
    <Checkbox
      :model-value="enabled"
      :label="t('backoffice.pipelines.forms.finally.label')"
      @update:model-value="toggle"
    />
    <p class="text-ink-muted text-body-sm">
      {{ t('backoffice.pipelines.forms.finally.hint') }}
    </p>
    <p
      v-if="edits.errors.finally"
      class="text-danger text-body-sm"
      role="alert"
    >
      <span class="sr-only">{{ t('backoffice.pipelines.forms.error') }}: </span
      >{{ edits.errors.finally }}
    </p>
    <ul v-if="finallyProblems.length" class="text-danger text-body-sm">
      <li v-for="problem in finallyProblems" :key="problem.message">
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ problem.message }}
      </li>
    </ul>
  </fieldset>
</template>
