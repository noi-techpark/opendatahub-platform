<script setup lang="ts">
import { Alert, Button } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { errorText } from '../../api/error-text.ts'

defineProps<{
  // The read of a page the person asked for by number failed.
  walkError: Error | null
  // The page that is open failed to load.
  failed: boolean
  page: number
}>()
defineEmits<{ first: [] }>()

const { t } = useMessages()
</script>

<template>
  <Alert v-if="walkError" tone="danger">{{ errorText(walkError, t) }}</Alert>
  <div v-if="failed && page > 1">
    <Button @click="$emit('first')">
      {{ t('backoffice.list.pager.first') }}
    </Button>
  </div>
</template>
