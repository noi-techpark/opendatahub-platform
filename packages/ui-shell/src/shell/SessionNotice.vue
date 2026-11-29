<script setup lang="ts">
import { Alert, SaveFailedNotice, container } from 'opendatahub-vue-design'
import { useSessionState } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ languageSaveFailed?: boolean }>()
defineEmits<{ retryLanguage: [] }>()

const { t } = useMessages()
const { notice } = useSessionState()
</script>

<template>
  <div v-if="notice" :class="[container, 'pt-4']">
    <Alert tone="warning" :title="t('auth.notices.unreachable.title')">
      {{ t('auth.notices.unreachable.message') }}
    </Alert>
  </div>
  <SaveFailedNotice
    v-if="languageSaveFailed"
    :message="t('shell.language.saveFailed')"
    :retry-label="t('common.retry')"
    @retry="$emit('retryLanguage')"
  />
</template>
