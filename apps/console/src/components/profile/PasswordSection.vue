<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { usePasswordForm } from '../../composables/use-password-form.ts'
import { panelClass } from '../../ui/classes.ts'
import AccountField from './AccountField.vue'

const { t } = useMessages()
const form = usePasswordForm()

const nextError = computed(() => {
  const key = form.nextError.value
  if (!key) return undefined
  return form.policyDetail.value
    ? `${t(key)} ${form.policyDetail.value}`
    : t(key)
})
</script>

<template>
  <section
    :class="[panelClass, 'flex flex-col gap-4']"
    aria-labelledby="password"
  >
    <h2 id="password" class="text-body-lg font-bold">
      {{ t('console.profile.password.title') }}
    </h2>
    <p class="text-body text-ink-muted">
      {{ t('console.profile.password.intro') }}
    </p>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="form.submit">
      <AccountField
        v-model="form.current.value"
        type="password"
        :label="t('console.profile.password.current')"
        autocomplete="current-password"
        :error="
          form.currentError.value ? t(form.currentError.value) : undefined
        "
      />
      <AccountField
        v-model="form.next.value"
        type="password"
        :label="t('console.profile.password.new')"
        autocomplete="new-password"
        :error="nextError"
      />
      <AccountField
        v-model="form.confirm.value"
        type="password"
        :label="t('console.profile.password.confirm')"
        autocomplete="new-password"
        :error="
          form.confirmError.value ? t(form.confirmError.value) : undefined
        "
      />
      <Alert v-if="form.formError.value" tone="danger">{{
        t(form.formError.value)
      }}</Alert>
      <Alert v-else-if="form.saved.value" tone="success">{{
        t(
          form.otherSessionsEnded.value
            ? 'console.profile.password.savedOthersEnded'
            : 'console.profile.password.savedOthersKept',
        )
      }}</Alert>
      <div>
        <Button
          type="submit"
          variant="primary"
          :loading="form.submitting.value"
        >
          {{ t('console.profile.password.submit') }}
        </Button>
      </div>
    </form>
  </section>
</template>
