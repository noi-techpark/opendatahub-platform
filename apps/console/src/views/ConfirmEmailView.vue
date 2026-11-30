<script setup lang="ts">
import { Alert, Button, PageHeader } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useEmailConfirmation } from '../composables/use-email-confirmation.ts'

const { t } = useMessages()
const confirmation = useEmailConfirmation()
</script>

<template>
  <div class="max-w-form flex flex-col gap-6">
    <PageHeader :title="t('console.profile.confirm.title')" />

    <p
      v-if="confirmation.status.value === 'confirming'"
      class="text-ink-muted"
      role="status"
    >
      {{ t('console.profile.confirm.working') }}
    </p>
    <Alert v-else-if="confirmation.status.value === 'done'" tone="success">{{
      t('console.profile.confirm.done', {
        email: confirmation.person.value?.email ?? '',
      })
    }}</Alert>
    <template v-else>
      <Alert tone="danger">{{
        t(confirmation.error.value ?? 'console.profile.errors.failed')
      }}</Alert>
      <p class="text-body text-ink-muted">
        {{ t('console.profile.confirm.failedHint') }}
      </p>
    </template>

    <div v-if="confirmation.status.value !== 'confirming'">
      <Button href="/profile" variant="primary">{{
        t('console.profile.confirm.back')
      }}</Button>
    </div>
  </div>
</template>
