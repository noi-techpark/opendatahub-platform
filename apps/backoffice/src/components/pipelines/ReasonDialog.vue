<script setup lang="ts">
import { Button, FormField, Modal } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref, useId } from 'vue'
import TextArea from '../form/TextArea.vue'

const props = withDefaults(
  defineProps<{
    title: string
    description: string
    confirmLabel: string
    pending?: boolean
    error?: string
    variant?: 'danger' | 'primary'
    hint?: string
  }>(),
  { pending: false, error: '', variant: 'primary', hint: '' },
)
const emit = defineEmits<{ confirm: [reason: string] }>()

const { t } = useMessages()
const shown = ref(false)
const reason = ref('')
const formId = useId()

defineExpose({
  open: () => {
    reason.value = ''
    shown.value = true
  },
  close: () => (shown.value = false),
})
</script>

<template>
  <Modal
    v-model:open="shown"
    size="sm"
    :title="title"
    :description="description"
    :close-label="t('common.close')"
  >
    <form :id="formId" @submit.prevent.stop="emit('confirm', reason)">
      <FormField
        :label="t('backoffice.pipelines.dialog.reasonLabel')"
        :hint="props.hint || t('backoffice.pipelines.dialog.reasonHint')"
      >
        <template #default="field">
          <TextArea v-model="reason" v-bind="field" :rows="3" maxlength="500" />
        </template>
      </FormField>
      <p v-if="error" class="text-body-sm text-danger mt-3" role="alert">
        {{ error }}
      </p>
    </form>
    <template #footer>
      <Button @click="shown = false">
        {{ t('backoffice.pipelines.dialog.keep') }}
      </Button>
      <Button
        type="submit"
        :form="formId"
        :variant="variant"
        :disabled="pending"
        :loading="pending"
      >
        {{ pending ? t('backoffice.pipelines.dialog.working') : confirmLabel }}
      </Button>
    </template>
  </Modal>
</template>
