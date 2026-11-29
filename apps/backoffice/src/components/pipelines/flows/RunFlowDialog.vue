<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import { isPaused } from '../../../api/result.ts'
import type { Flow } from '../../../composables/engine-types.ts'
import { useStartFlowRun } from '../../../composables/use-pipelines.ts'
import TextField from '../../form/TextField.vue'
import { heldByWords } from '../bindings/binding-text.ts'
import { runProblemMessage } from '../engine.ts'
import { useTestTargets } from '../testrun/use-test-targets.ts'

function key(name: string) {
  return `backoffice.pipelines.flows.run.${name}` as MessageKey
}

const props = defineProps<{ flow: Flow }>()
const emit = defineEmits<{ started: [message: string] }>()

const { t } = useMessages()
const shown = ref(false)
const target = ref('')
const failure = ref('')
const heldBy = ref<string[]>([])
const id = useId()
const opened = ref(false)

const start = useStartFlowRun()
const targets = useTestTargets(
  () => props.flow.name,
  () => opened.value && props.flow.target === 'distribution',
)

const needsTarget = computed(() => props.flow.target !== 'catalog')
const targetLabel = computed(() =>
  t(key(props.flow.target === 'dataset' ? 'dataset' : 'distribution')),
)
const overriding = computed(() => heldBy.value.length > 0)

function open() {
  target.value = ''
  failure.value = ''
  heldBy.value = []
  start.reset()
  opened.value = true
  shown.value = true
}

function close() {
  shown.value = false
}

async function submit() {
  failure.value = ''
  const value = target.value.trim()
  if (needsTarget.value && !value) {
    failure.value = t(key('needTarget'), {
      target: targetLabel.value.toLowerCase(),
    })
    return
  }
  try {
    await start.mutateAsync({
      flow: props.flow.name,
      ...(props.flow.target === 'distribution'
        ? { distributionId: value }
        : {}),
      ...(props.flow.target === 'dataset' ? { datasetId: value } : {}),
      force: overriding.value,
    })
  } catch (error) {
    if (isPaused(error)) {
      heldBy.value = error.pauses
      return
    }
    failure.value = runProblemMessage(error, t)
    return
  }
  emit(
    'started',
    t('backoffice.pipelines.effective.queued', { flow: props.flow.name }),
  )
  close()
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    size="sm"
    :title="t(key('title'), { flow: flow.name })"
    :description="
      needsTarget
        ? t(key('describeTarget'), { target: targetLabel.toLowerCase() })
        : t(key('describeCatalog'))
    "
    :close-label="t('common.close')"
  >
    <form
      :id="`${id}-form`"
      class="flex flex-col gap-4"
      @submit.prevent.stop="submit"
    >
      <template v-if="needsTarget">
        <TextField
          v-model="target"
          :label="targetLabel"
          mono
          :list="`${id}-targets`"
          :hint="
            t(
              key(
                flow.target === 'dataset' ? 'hintDataset' : 'hintDistribution',
              ),
            )
          "
        />
        <datalist :id="`${id}-targets`">
          <option
            v-for="item in targets.data.value ?? []"
            :key="item.id"
            :value="item.id"
          >
            {{ item.title }}
          </option>
        </datalist>
      </template>
      <Alert v-if="heldBy.length" tone="warning">
        {{
          t(key('held'), {
            by: heldBy.map((item) => heldByWords(t, item)).join(', '),
          })
        }}
      </Alert>
      <p v-if="failure" class="text-body-sm text-danger" role="alert">
        {{ failure }}
      </p>
    </form>
    <template #footer>
      <Button @click="close">{{ t('common.cancel') }}</Button>
      <Button
        type="submit"
        variant="primary"
        :form="`${id}-form`"
        :disabled="start.isPending.value"
        :loading="start.isPending.value"
      >
        {{
          start.isPending.value
            ? t(key('starting'))
            : overriding
              ? t(key('runDespite'))
              : t(key('runNow'))
        }}
      </Button>
    </template>
  </Modal>
</template>
