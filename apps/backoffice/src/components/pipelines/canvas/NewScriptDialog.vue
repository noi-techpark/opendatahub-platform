<script setup lang="ts">
import { Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref, useId } from 'vue'
import TextField from '../../form/TextField.vue'
import { scriptNameProblem } from '../script/starter.ts'

const props = defineProps<{ defaultName: string; taken: string[] }>()
const emit = defineEmits<{ create: [name: string] }>()

const { t } = useMessages()
const shown = ref(false)
const formId = useId()
const name = ref(props.defaultName)
const error = ref('')

function open() {
  name.value = props.defaultName
  error.value = ''
  shown.value = true
}

function close() {
  shown.value = false
}

function submit() {
  error.value = scriptNameProblem(name.value, props.taken, t)
  if (error.value) return
  emit('create', name.value.trim())
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    size="sm"
    :title="t('backoffice.pipelines.canvas.newScript.title')"
    :close-label="t('common.close')"
  >
    <form
      :id="formId"
      class="flex flex-col gap-4"
      data-testid="new-script-dialog"
      novalidate
      @submit.prevent="submit"
    >
      <p class="text-ink-muted">
        {{ t('backoffice.pipelines.canvas.newScript.body') }}
      </p>
      <TextField
        v-model="name"
        :label="t('backoffice.pipelines.canvas.newScript.name')"
        mono
        required
        :error="error"
        :hint="
          t('backoffice.pipelines.canvas.newScript.hint', {
            example: 'flow.step',
          })
        "
      />
    </form>
    <template #footer>
      <Button @click="close">{{ t('common.cancel') }}</Button>
      <Button
        type="submit"
        variant="primary"
        :form="formId"
        data-testid="create-script"
      >
        {{ t('backoffice.pipelines.canvas.newScript.submit') }}
      </Button>
    </template>
  </Modal>
</template>
