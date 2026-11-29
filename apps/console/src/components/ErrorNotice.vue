<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()

const { t } = useMessages()
</script>

<template>
  <Alert tone="danger">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span>{{ message }}</span>
      <Button size="sm" @click="$emit('retry')">{{ t('common.retry') }}</Button>
    </div>
  </Alert>
</template>
