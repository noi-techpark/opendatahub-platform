<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import type {
  Flow,
  ValidationProblem,
} from '../../../composables/engine-types.ts'
import TextField from '../../form/TextField.vue'

const props = withDefaults(
  defineProps<{
    flow: string
    revision: number
    activeRevision?: number
    initialMessage?: string
    pending?: boolean
    error?: string
    // Bindings the revision would invalidate, as the engine lists them.
    problems?: ValidationProblem[]
    done?: Flow
  }>(),
  {
    activeRevision: undefined,
    initialMessage: '',
    pending: false,
    error: '',
    problems: () => [],
    done: undefined,
  },
)
const emit = defineEmits<{
  confirm: [input: { message: string; force: boolean }]
}>()

const { t } = useMessages()
const shown = ref(false)
const message = ref('')
const formId = useId()

const rollback = computed(
  () =>
    props.activeRevision !== undefined && props.revision < props.activeRevision,
)
const blocked = computed(() => props.problems.length > 0)
const title = computed(() => {
  if (props.done)
    return t('backoffice.pipelines.flowEditor.activate.doneTitle', {
      revision: props.done.activeRevision ?? props.revision,
      flow: props.flow,
    })
  return t(
    rollback.value
      ? 'backoffice.pipelines.flowEditor.activate.rollbackTitle'
      : 'backoffice.pipelines.flowEditor.activate.title',
    { flow: props.flow, revision: props.revision },
  )
})
const submitLabel = computed(() => {
  if (props.pending) return t('backoffice.pipelines.flowEditor.working')
  if (blocked.value) return t('backoffice.pipelines.flowEditor.activate.anyway')
  return t(
    rollback.value
      ? 'backoffice.pipelines.flowEditor.activate.rollback'
      : 'backoffice.pipelines.flowEditor.activate.submit',
  )
})

function open() {
  message.value = props.initialMessage
  shown.value = true
}

function close() {
  shown.value = false
}

function submit() {
  if (!message.value.trim()) return
  emit('confirm', { message: message.value.trim(), force: blocked.value })
}

defineExpose({ open, close })
</script>

<template>
  <Modal v-model:open="shown" :title="title" :close-label="t('common.close')">
    <div
      v-if="done"
      class="flex flex-col gap-4"
      data-testid="flow-activate-dialog"
    >
      <p class="text-ink-muted">
        {{ t('backoffice.pipelines.flowEditor.activate.doneBody') }}
      </p>
    </div>
    <form
      v-else
      :id="formId"
      class="flex flex-col gap-4"
      data-testid="flow-activate-dialog"
      novalidate
      @submit.prevent="submit"
    >
      <p class="text-ink-muted">
        {{
          activeRevision !== undefined
            ? t('backoffice.pipelines.flowEditor.activate.replaces', {
                revision,
                active: activeRevision,
              })
            : t('backoffice.pipelines.flowEditor.activate.becomes', {
                revision,
              })
        }}
      </p>
      <p class="text-ink-muted text-body-sm" data-testid="script-note">
        {{
          t('backoffice.pipelines.flowEditor.activate.scriptNote', {
            pin: 'name@N',
          })
        }}
      </p>
      <TextField
        v-model="message"
        :label="t('backoffice.pipelines.flowEditor.activate.why')"
        required
        :hint="t('backoffice.pipelines.flowEditor.activate.whyHint')"
      />
      <Alert
        v-if="blocked"
        tone="warning"
        :title="
          t(
            problems.length === 1
              ? 'backoffice.pipelines.flowEditor.activate.invalidOne'
              : 'backoffice.pipelines.flowEditor.activate.invalid',
            { count: problems.length },
          )
        "
        data-testid="invalid-bindings"
      >
        <ul class="list-disc pl-5">
          <li v-for="problem in problems" :key="problem.path + problem.message">
            <span class="font-mono">{{ problem.path }}</span>:
            {{ problem.message }}
          </li>
        </ul>
        <p class="mt-1">
          {{ t('backoffice.pipelines.flowEditor.activate.invalidNote') }}
        </p>
      </Alert>
      <Alert v-else-if="error" tone="danger">{{ error }}</Alert>
    </form>
    <template #footer>
      <template v-if="done">
        <Button variant="primary" @click="close">
          {{ t('common.close') }}
        </Button>
      </template>
      <template v-else>
        <Button @click="close">{{ t('common.cancel') }}</Button>
        <Button
          type="submit"
          :variant="blocked ? 'danger' : 'primary'"
          :form="formId"
          :disabled="pending || !message.trim()"
          :loading="pending"
        >
          {{ submitLabel }}
        </Button>
      </template>
    </template>
  </Modal>
</template>
