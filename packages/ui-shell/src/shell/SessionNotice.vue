<script setup lang="ts">
import { Alert, Button, container } from '@odh/design-system'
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
  <div v-if="languageSaveFailed" :class="[container, 'pt-4']">
    <Alert tone="warning">
      <p>{{ t('shell.language.saveFailed') }}</p>
      <div class="mt-3">
        <Button size="sm" @click="$emit('retryLanguage')">
          {{ t('common.retry') }}
        </Button>
      </div>
    </Alert>
  </div>
</template>
