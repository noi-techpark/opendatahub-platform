<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  name: string
  busy: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { default: false })
defineEmits<{ confirm: [] }>()

const { t } = useMessages()
</script>

<template>
  <Modal
    v-model:open="open"
    :title="t('console.credentials.tokens.revokeTitle')"
    :close-label="t('common.close')"
    size="sm"
  >
    <p class="text-body">
      {{ t('console.credentials.tokens.revokeBody', { name }) }}
    </p>
    <Alert v-if="error" tone="danger" class="mt-4">{{ error }}</Alert>
    <template #footer>
      <Button @click="open = false">{{ t('common.cancel') }}</Button>
      <Button variant="danger" :loading="busy" @click="$emit('confirm')">
        {{ t('console.credentials.tokens.revokeConfirm') }}
      </Button>
    </template>
  </Modal>
</template>
