<script setup lang="ts">
import { Alert, Button, Modal, container } from '@odh/design-system'
import { useSessionExpired } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { failureMessage } from '../auth/failure-message.ts'

const { t } = useMessages()
const expired = useSessionExpired()
// Escape, the close button and the overlay dismiss the dialog; the sign-in is still needed, so
// the prompt stays on the page as a banner until the person signs in again or out.
const dismissed = ref(false)
const dialogOpen = computed(() => expired.open.value && !dismissed.value)
const banner = computed(() => expired.open.value && dismissed.value)
const failure = computed(() =>
  expired.failure.value ? failureMessage(expired.failure.value, t) : null,
)

watch(expired.open, (open) => {
  if (!open) dismissed.value = false
})

function onOpenChange(open: boolean): void {
  if (!open) dismissed.value = true
}
</script>

<template>
  <Modal
    :open="dialogOpen"
    :title="t('auth.sessionExpired.title')"
    :description="t('auth.sessionExpired.body')"
    :close-label="t('common.close')"
    size="sm"
    @update:open="onOpenChange"
  >
    <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
    <template #footer>
      <Button variant="secondary" @click="expired.signOut()">
        {{ t('common.signOut') }}
      </Button>
      <Button
        variant="primary"
        :loading="expired.working.value"
        @click="expired.signInAgain()"
      >
        {{ t('auth.sessionExpired.signInAgain') }}
      </Button>
    </template>
  </Modal>

  <div v-if="banner" :class="[container, 'pt-4']" data-testid="session-expired">
    <Alert tone="warning" :title="t('auth.sessionExpired.title')">
      <p>{{ t('auth.sessionExpired.body') }}</p>
      <p v-if="failure" class="mt-2 font-bold">{{ failure }}</p>
      <div class="mt-3 flex flex-wrap gap-3">
        <Button
          variant="primary"
          size="sm"
          :loading="expired.working.value"
          @click="expired.signInAgain()"
        >
          {{ t('auth.sessionExpired.signInAgain') }}
        </Button>
        <Button size="sm" @click="expired.signOut()">
          {{ t('common.signOut') }}
        </Button>
      </div>
    </Alert>
  </div>
</template>
