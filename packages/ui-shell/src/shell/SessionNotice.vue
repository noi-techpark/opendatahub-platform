<script setup lang="ts">
import {
  Alert,
  Button,
  SaveFailedNotice,
  container,
} from 'opendatahub-vue-design'
import { useSession, useSessionState } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref } from 'vue'

defineProps<{ languageSaveFailed?: boolean }>()
defineEmits<{ retryLanguage: [] }>()

const { t } = useMessages()
const session = useSession()
const { notice } = useSessionState()
const asking = ref(false)

async function askAgain(): Promise<void> {
  asking.value = true
  try {
    await session.checkSso({ announce: true })
  } finally {
    asking.value = false
  }
}
</script>

<template>
  <div v-if="notice" :class="[container, 'pt-4']">
    <Alert tone="warning" :title="t('auth.notices.unreachable.title')">
      {{ t('auth.notices.unreachable.message') }}
      <div class="mt-3">
        <Button variant="secondary" :loading="asking" @click="askAgain()">
          {{ t('common.retry') }}
        </Button>
      </div>
    </Alert>
  </div>
  <SaveFailedNotice
    v-if="languageSaveFailed"
    :message="t('shell.language.saveFailed')"
    :retry-label="t('common.retry')"
    @retry="$emit('retryLanguage')"
  />
</template>
