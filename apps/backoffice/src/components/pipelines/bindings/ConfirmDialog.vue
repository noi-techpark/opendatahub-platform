<script setup lang="ts">
import { Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref } from 'vue'

withDefaults(
  defineProps<{
    title: string
    description: string
    confirmLabel: string
    pending?: boolean
    error?: string
    variant?: 'danger' | 'primary'
  }>(),
  { pending: false, error: '', variant: 'danger' },
)
defineEmits<{ confirm: [] }>()

const { t } = useMessages()
const shown = ref(false)

defineExpose({
  open: () => (shown.value = true),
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
    <p v-if="error" class="text-body-sm text-danger" role="alert">
      {{ error }}
    </p>
    <template #footer>
      <Button @click="shown = false">
        {{ t('backoffice.pipelines.dialog.keep') }}
      </Button>
      <Button
        :variant="variant"
        :disabled="pending"
        :loading="pending"
        @click="$emit('confirm')"
      >
        {{ pending ? t('backoffice.pipelines.dialog.working') : confirmLabel }}
      </Button>
    </template>
  </Modal>
</template>
