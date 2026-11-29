<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { errorText } from '../api/error-text.ts'

withDefaults(
  defineProps<{
    loading: boolean
    error?: Error | null
    loadingText?: string
  }>(),
  { error: null, loadingText: undefined },
)

defineEmits<{ retry: [] }>()

const { t } = useMessages()
</script>

<template>
  <p
    v-if="loading"
    class="text-ink-muted animate-pulse motion-reduce:animate-none"
    role="status"
  >
    {{ loadingText ?? t('common.loading') }}
  </p>
  <Alert
    v-else-if="error"
    tone="danger"
    :title="t('backoffice.queryState.failed')"
  >
    <p>{{ errorText(error, t) }}</p>
    <div class="mt-2">
      <Button size="sm" @click="$emit('retry')">{{ t('common.retry') }}</Button>
    </div>
  </Alert>
  <slot v-else />
</template>
