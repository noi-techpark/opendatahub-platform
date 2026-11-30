<script setup lang="ts">
import { Alert, Button, Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { useEmailForm } from '../../composables/use-email-form.ts'
import { panelClass } from '../../ui/classes.ts'
import AccountField from './AccountField.vue'

const { t } = useMessages()
const me = useMe()
const form = useEmailForm()
</script>

<template>
  <section :class="[panelClass, 'flex flex-col gap-4']" aria-labelledby="email">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h2 id="email" class="text-body-lg font-bold">
        {{ t('console.profile.email.title') }}
      </h2>
      <Tag
        v-if="me.data.value"
        :tone="form.unverified.value ? 'warning' : 'success'"
        >{{
          form.unverified.value
            ? t('console.profile.email.unverified')
            : t('console.profile.email.verified')
        }}</Tag
      >
    </div>
    <p class="text-body" data-testid="current-email">
      {{ me.data.value?.email }}
    </p>

    <Alert v-if="form.unverified.value" tone="warning">
      <div class="flex flex-col items-start gap-2">
        <span>{{
          t('console.profile.email.unverifiedNotice', {
            email: me.data.value?.email ?? '',
          })
        }}</span>
        <Button size="sm" :loading="form.resending.value" @click="form.resend">
          {{ t('console.profile.email.resend') }}
        </Button>
      </div>
    </Alert>
    <Alert v-if="form.resentTo.value" tone="success">{{
      t('console.profile.email.resent', { email: form.resentTo.value })
    }}</Alert>

    <p class="text-body text-ink-muted">
      {{ t('console.profile.email.intro') }}
    </p>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="form.submit">
      <AccountField
        v-model="form.email.value"
        type="email"
        :label="t('console.profile.email.newEmail')"
        autocomplete="email"
        :error="form.emailError.value ? t(form.emailError.value) : undefined"
      />
      <AccountField
        v-model="form.password.value"
        type="password"
        :label="t('console.profile.email.currentPassword')"
        autocomplete="current-password"
        :error="
          form.passwordError.value ? t(form.passwordError.value) : undefined
        "
      />
      <Alert v-if="form.formError.value" tone="danger">{{
        t(form.formError.value)
      }}</Alert>
      <Alert v-else-if="form.sentTo.value" tone="success">{{
        t('console.profile.email.sent', { email: form.sentTo.value })
      }}</Alert>
      <div>
        <Button
          type="submit"
          variant="primary"
          :loading="form.submitting.value"
        >
          {{ t('console.profile.email.submit') }}
        </Button>
      </div>
    </form>
  </section>
</template>
