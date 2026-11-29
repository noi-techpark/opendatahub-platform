<script setup lang="ts">
import { Button, Modal, Panel } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref } from 'vue'

defineProps<{ name: string; pending: boolean; error?: string }>()
defineEmits<{ confirm: [] }>()

const { t } = useMessages()
const open = ref(false)

defineExpose({ close: () => (open.value = false) })
</script>

<template>
  <Panel :title="t('backoffice.editor.delete.title')">
    <p class="text-body-sm text-ink-muted mb-3">
      {{ t('backoffice.editor.delete.description', { name }) }}
    </p>
    <Button variant="danger" size="sm" @click="open = true">
      {{ t('backoffice.editor.delete.open') }}
    </Button>
    <p v-if="error" class="text-body-sm text-danger mt-2" role="alert">
      {{ error }}
    </p>
    <Modal
      v-model:open="open"
      size="sm"
      :title="t('backoffice.editor.delete.question', { name })"
      :description="t('backoffice.editor.delete.irreversible')"
      :close-label="t('common.close')"
    >
      <template #footer>
        <Button @click="open = false">{{ t('common.cancel') }}</Button>
        <Button
          variant="danger"
          :disabled="pending"
          :loading="pending"
          @click="$emit('confirm')"
        >
          {{ t('backoffice.editor.delete.confirm') }}
        </Button>
      </template>
    </Modal>
  </Panel>
</template>
