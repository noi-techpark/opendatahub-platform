<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ overflow: boolean }>()

const { t } = useMessages()
</script>

<template>
  <Alert v-if="overflow" tone="warning" data-testid="url-overflow">
    {{ t('backoffice.urlOverflow') }}
  </Alert>
</template>
