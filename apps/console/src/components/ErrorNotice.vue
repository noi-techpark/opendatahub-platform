<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  message: string
  reason?: string | undefined
  detail?: string | undefined
}>()
defineEmits<{ retry: [] }>()

const { t } = useMessages()
</script>

<template>
  <Alert tone="danger">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="flex flex-col gap-1">
        <span>{{ message }}</span>
        <span v-if="reason">{{ reason }}</span>
        <span v-if="detail" class="text-caption break-all opacity-80">{{
          detail
        }}</span>
      </div>
      <Button size="sm" @click="$emit('retry')">{{ t('common.retry') }}</Button>
    </div>
  </Alert>
</template>
