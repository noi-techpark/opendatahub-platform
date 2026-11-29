<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId } from 'vue'
import TextField from '../../form/TextField.vue'

const props = withDefaults(
  defineProps<{
    flow: string
    activeRevision?: number
    pending?: boolean
    error?: string
    // Set once the flow is inactive.
    done?: boolean
  }>(),
  { activeRevision: undefined, pending: false, error: '', done: false },
)
const emit = defineEmits<{ confirm: [input: { message: string }] }>()

const { t } = useMessages()
const shown = ref(false)
const message = ref('')
const formId = useId()

const title = computed(() =>
  t(
    props.done
      ? 'backoffice.pipelines.flowEditor.deactivate.doneTitle'
      : 'backoffice.pipelines.flowEditor.deactivate.title',
    { flow: props.flow },
  ),
)

function open() {
  message.value = t('backoffice.pipelines.flowEditor.deactivate.defaultWhy', {
    flow: props.flow,
  })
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
  <Modal v-model:open="shown" :title="title" :close-label="t('common.close')">
    <p v-if="done" class="text-ink-muted" data-testid="flow-deactivate-dialog">
      {{ t('backoffice.pipelines.flowEditor.deactivate.doneBody') }}
    </p>
    <form
      v-else
      :id="formId"
      class="flex flex-col gap-4"
      data-testid="flow-deactivate-dialog"
      novalidate
      @submit.prevent="submit"
    >
      <div class="text-ink-muted flex flex-col gap-2" data-testid="what-stops">
        <p class="text-ink font-bold">
          {{ t('backoffice.pipelines.flowEditor.deactivate.stops') }}
        </p>
        <ul class="list-disc pl-5">
          <li>
            {{ t('backoffice.pipelines.flowEditor.deactivate.stopsSchedule') }}
          </li>
          <li>
            {{ t('backoffice.pipelines.flowEditor.deactivate.stopsAfterRun') }}
          </li>
          <li>
            {{ t('backoffice.pipelines.flowEditor.deactivate.stopsManual') }}
          </li>
        </ul>
        <p class="text-ink font-bold">
          {{ t('backoffice.pipelines.flowEditor.deactivate.continues') }}
        </p>
        <ul class="list-disc pl-5">
          <li>
            {{
              t('backoffice.pipelines.flowEditor.deactivate.continuesQueued')
            }}
          </li>
          <li>
            {{
              t('backoffice.pipelines.flowEditor.deactivate.continuesStored')
            }}
          </li>
        </ul>
        <p>
          {{
            activeRevision !== undefined
              ? t(
                  'backoffice.pipelines.flowEditor.deactivate.againWithActive',
                  {
                    revision: activeRevision,
                  },
                )
              : t('backoffice.pipelines.flowEditor.deactivate.again')
          }}
        </p>
      </div>
      <TextField
        v-model="message"
        :label="t('backoffice.pipelines.flowEditor.activate.why')"
        required
        :hint="t('backoffice.pipelines.flowEditor.activate.whyHint')"
      />
      <Alert v-if="error" tone="danger">{{ error }}</Alert>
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
          variant="danger"
          :form="formId"
          :disabled="pending || !message.trim()"
          :loading="pending"
        >
          {{
            pending
              ? t('backoffice.pipelines.flowEditor.working')
              : t('backoffice.pipelines.flowEditor.deactivate.submit')
          }}
        </Button>
      </template>
    </template>
  </Modal>
</template>
