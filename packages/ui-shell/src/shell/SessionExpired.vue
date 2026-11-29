<script setup lang="ts">
import { SessionExpired as ExpiredDialog } from 'opendatahub-vue-design'
import { useSessionExpired } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { failureMessage } from '../auth/failure-message.ts'

const { t } = useMessages()
const expired = useSessionExpired()
const failure = computed(() =>
  expired.failure.value ? failureMessage(expired.failure.value, t) : undefined,
)
</script>

<template>
  <ExpiredDialog
    :open="expired.open.value"
    :title="t('auth.sessionExpired.title')"
    :message="t('auth.sessionExpired.body')"
    :sign-in-again-label="t('auth.sessionExpired.signInAgain')"
    :sign-out-label="t('common.signOut')"
    :close-label="t('common.close')"
    :failure="failure"
    :working="expired.working.value"
    @sign-in-again="expired.signInAgain()"
    @sign-out="expired.signOut()"
  />
</template>
