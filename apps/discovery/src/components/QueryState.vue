<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

withDefaults(
  defineProps<{
    loading: boolean
    error?: Error | null
  }>(),
  { error: null },
)

defineEmits<{ retry: [] }>()

const { t } = useMessages()
</script>

<template>
  <p
    v-if="loading"
    class="text-ink-muted motion-safe:animate-pulse"
    role="status"
  >
    {{ t('common.loading') }}
  </p>
  <Alert v-else-if="error" tone="danger" :title="t('discovery.loadFailed')">
    <p>{{ error.message }}</p>
    <Button class="mt-3" size="sm" @click="$emit('retry')">
      {{ t('common.retry') }}
    </Button>
  </Alert>
  <slot v-else />
</template>
