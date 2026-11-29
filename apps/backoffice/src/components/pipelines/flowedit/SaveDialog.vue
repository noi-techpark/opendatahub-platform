<script setup lang="ts">
import { Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref, useId } from 'vue'
import TextField from '../../form/TextField.vue'

const props = defineProps<{
  // A flow that is not stored yet is named here.
  creating: boolean
  name: string
  saving: boolean
  messageError: string
  nameError: string
  // The revision the changes start from; absent for a new flow.
  base?: number
}>()
const emit = defineEmits<{
  submit: [input: { message: string; name: string }]
}>()

const { t } = useMessages()
const shown = ref(false)
const message = ref('')
const typed = ref('')
const formId = useId()

function open() {
  typed.value = props.name
  shown.value = true
}

function close() {
  message.value = ''
  shown.value = false
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    :title="t('backoffice.pipelines.flowEditor.save.title')"
    :close-label="t('common.close')"
  >
    <form
      :id="formId"
      class="flex flex-col gap-4"
      data-testid="save-dialog"
      novalidate
      @submit.prevent="emit('submit', { message, name: typed })"
    >
      <p class="text-ink-muted">
        <template v-if="base !== undefined">
          {{
            t('backoffice.pipelines.flowEditor.save.base', { revision: base })
          }}
        </template>
        {{ t('backoffice.pipelines.flowEditor.save.notActive') }}
      </p>
      <TextField
        v-if="creating"
        v-model="typed"
        :label="t('backoffice.pipelines.flowEditor.save.name')"
        mono
        required
        :error="nameError"
        :hint="
          t('backoffice.pipelines.flowEditor.save.nameHint', {
            example: 'parking-stations',
          })
        "
      />
      <TextField
        v-model="message"
        :label="t('backoffice.pipelines.flowEditor.save.message')"
        required
        :error="messageError"
        :hint="t('backoffice.pipelines.flowEditor.save.messageHint')"
      />
    </form>
    <template #footer>
      <Button @click="close">{{ t('common.cancel') }}</Button>
      <Button
        type="submit"
        variant="primary"
        :form="formId"
        :disabled="saving"
        :loading="saving"
      >
        {{
          saving
            ? t('backoffice.editor.saving')
            : t('backoffice.pipelines.flowEditor.save.submit')
        }}
      </Button>
    </template>
  </Modal>
</template>
