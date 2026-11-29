<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import TextField from '../../form/TextField.vue'

const props = withDefaults(
  defineProps<{
    script: string
    revision: number
    activeRevision?: number
    initialMessage?: string
    pending?: boolean
    error?: string
    done?: boolean
  }>(),
  {
    activeRevision: undefined,
    initialMessage: '',
    pending: false,
    error: '',
    done: false,
  },
)
const emit = defineEmits<{
  confirm: [input: { message: string }]
}>()

const { t } = useMessages()
const shown = ref(false)
const message = ref('')
const formId = useId()

const rollback = computed(
  () =>
    props.activeRevision !== undefined && props.revision < props.activeRevision,
)
const title = computed(() => {
  const values = { script: props.script, revision: props.revision }
  if (props.done)
    return t('backoffice.pipelines.scriptEditor.activate.doneTitle', values)
  return t(
    rollback.value
      ? 'backoffice.pipelines.scriptEditor.activate.titleRollback'
      : 'backoffice.pipelines.scriptEditor.activate.titleActivate',
    values,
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
  emit('confirm', { message: message.value.trim() })
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    :title="title"
    :close-label="t('backoffice.pipelines.scriptEditor.activate.close')"
  >
    <p v-if="done" data-test="activation-result">
      {{ t('backoffice.pipelines.scriptEditor.activate.doneBody') }}
    </p>
    <form
      v-else
      :id="formId"
      class="flex flex-col gap-4"
      novalidate
      @submit.prevent="submit"
    >
      <p class="text-ink-muted" data-test="activation-effect">
        {{
          activeRevision !== undefined
            ? t('backoffice.pipelines.scriptEditor.activate.effectReplace', {
                revision,
                active: activeRevision,
              })
            : t('backoffice.pipelines.scriptEditor.activate.effectFirst', {
                revision,
              })
        }}
        {{
          t('backoffice.pipelines.scriptEditor.activate.effectKept', {
            pinned: `${script}@N`,
          })
        }}
      </p>
      <TextField
        v-model="message"
        :label="t('backoffice.pipelines.scriptEditor.activate.why')"
        required
        :hint="t('backoffice.pipelines.scriptEditor.activate.whyHint')"
      />
      <Alert v-if="error" tone="danger">{{ error }}</Alert>
    </form>
    <template #footer>
      <Button v-if="done" variant="primary" @click="close">
        {{ t('backoffice.pipelines.scriptEditor.activate.close') }}
      </Button>
      <template v-else>
        <Button @click="close">
          {{ t('backoffice.pipelines.scriptEditor.activate.cancel') }}
        </Button>
        <Button
          type="submit"
          variant="primary"
          :form="formId"
          :loading="pending"
          :disabled="!message.trim()"
        >
          {{
            pending
              ? t('backoffice.pipelines.scriptEditor.activate.working')
              : rollback
                ? t(
                    'backoffice.pipelines.scriptEditor.activate.confirmRollback',
                  )
                : t(
                    'backoffice.pipelines.scriptEditor.activate.confirmActivate',
                  )
          }}
        </Button>
      </template>
    </template>
  </Modal>
</template>
