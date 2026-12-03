<script setup lang="ts">
import { Alert, Button, container } from 'opendatahub-vue-design'
import { useAuthCallback, useSession } from '@opendatahub/auth/vue'
import { useLocaleController, useMessages } from '@opendatahub/i18n/vue'
import { useIdentity } from '@opendatahub/identity/vue'
import { computed, inject, onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { failureMessage } from '../auth/failure-message.ts'
import { adoptPerson } from '../locale/adopt-person.ts'
import { iamWaitKey } from '../shell/iam-wait.ts'

const { t } = useMessages()
const router = useRouter()
const session = useSession()
const { outcome, retry } = useAuthCallback()
const controller = useLocaleController()
const identity = useIdentity()
const iamWait = inject(iamWaitKey, 0)
let unmounted = false
onBeforeUnmount(() => (unmounted = true))

watch(outcome, async (current) => {
  if (current.status === 'left') void router.replace(current.next)
  if (current.status !== 'signed-in') return
  // The page they land on shows their name and language from its first paint.
  await adoptPerson({ session, identity, controller }, iamWait)
  if (unmounted || outcome.value !== current) return
  void router.replace(current.next)
})

const progress = computed(() =>
  outcome.value.status === 'handed-over'
    ? t('auth.callback.handedOver')
    : t('auth.callback.working'),
)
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
