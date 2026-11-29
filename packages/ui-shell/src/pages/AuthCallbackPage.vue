<script setup lang="ts">
import { Alert, Button, container } from 'opendatahub-vue-design'
import { useAuthCallback } from '@opendatahub/auth/vue'
import { useLocaleController, useMessages } from '@opendatahub/i18n/vue'
import { computed, watch } from 'vue'
import { failureMessage } from '../auth/failure-message.ts'

const emit = defineEmits<{
  /** The session is open; go to `next` inside the app. */
  signedIn: [next: string]
  /** Nothing to complete, as when Back left Keycloak's login: replace the page with `next`. */
  left: [next: string]
  /** Keycloak held no session; start a sign-in that returns to `next`. */
  signInRequired: [next: string]
}>()

const { t } = useMessages()
const { outcome, retry } = useAuthCallback()
const controller = useLocaleController()

watch(outcome, (current) => {
  // Nobody came back: a language kept for the person who might have is no longer anyone's.
  if (current.status === 'failed' || current.status === 'sign-in-required') {
    controller.release()
  }
  if (current.status === 'signed-in') emit('signedIn', current.next)
  if (current.status === 'left') emit('left', current.next)
  if (current.status === 'sign-in-required')
    emit('signInRequired', current.next)
})

const progress = computed(() => {
  switch (outcome.value.status) {
    case 'handed-over':
      return t('auth.callback.handedOver')
    case 'sign-in-required':
      return t('auth.callback.signInRequired')
    default:
      return t('auth.callback.working')
  }
})
</script>

<template>
  <div :class="[container, 'py-10']">
    <div v-if="outcome.status === 'failed'" class="flex flex-col gap-4">
      <Alert tone="danger" :title="t('auth.callback.failedTitle')">
        {{ failureMessage(outcome.failure, t) }}
      </Alert>
      <div>
        <Button variant="primary" @click="retry()">
          {{ t('common.retry') }}
        </Button>
      </div>
    </div>
    <p v-else role="status" class="text-body-lg">{{ progress }}</p>
  </div>
</template>
