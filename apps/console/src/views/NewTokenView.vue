<script setup lang="ts">
import {
  Breadcrumb,
  Button,
  FormField,
  PageHeader,
  Select,
  TextInput,
  TokenReveal,
} from '@odh/design-system'
import type { CreatedApiToken } from '@opendatahub/api'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ApiScopeField from '../components/ApiScopeField.vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import { useDateFormat } from '../composables/use-date-format.ts'
import { useTokenForm, type Expiry } from '../composables/use-token-form.ts'
import { accessLines } from '../tokens/grants.ts'

const { t } = useMessages()
const router = useRouter()
const formatDate = useDateFormat()
const form = useTokenForm()

const expiryOptions = computed(() =>
  (
    [
      ['30', 'console.tokenForm.expiry30'],
      ['90', 'console.tokenForm.expiry90'],
      ['365', 'console.tokenForm.expiry365'],
      ['never', 'console.tokenForm.expiryNever'],
    ] as const
  ).map(([value, key]) => ({ value, label: t(key) })),
)

// The value lives only in this ref. It is dropped when the dialog closes or the page goes, and
// is never written to storage, the router state or a log.
const created = ref<CreatedApiToken | null>(null)
const revealOpen = ref(false)

watch(revealOpen, (open) => {
  if (open) return
  created.value = null
  void router.push('/tokens')
})
onBeforeUnmount(() => {
  created.value = null
})

async function submit(): Promise<void> {
  const token = await form.submit()
  if (!token) return
  created.value = token
  revealOpen.value = true
}

const revealed = computed(() => {
  const token = created.value?.token
  if (!token) return null
  const apis = form.scopes.value
  const lines = accessLines(token, apis)
  return {
    permission:
      lines.length === 0
        ? t('console.reveal.noAccess')
        : lines.map((line) => line.label).join(', '),
    expires: token.expiresAt
      ? formatDate(token.expiresAt)
      : t('console.tokens.expires.never'),
  }
})
</script>

<template>
  <div class="max-w-form flex flex-col gap-6">
    <PageHeader :title="t('console.tokenForm.title')">
      <template #breadcrumb>
        <Breadcrumb
          size="sm"
          :items="[
            { label: t('console.tokenForm.breadcrumb'), href: '/tokens' },
            { label: t('console.tokenForm.title') },
          ]"
        />
      </template>
    </PageHeader>

    <ErrorNotice
      v-if="form.status.value === 'error'"
      :message="t('console.tokens.loadFailed')"
      @retry="form.reload"
    />
    <p
      v-else-if="form.status.value === 'loading'"
      class="text-ink-muted"
      role="status"
    >
      {{ t('common.loading') }}
    </p>

    <form
      v-else
      class="flex flex-col gap-6"
      novalidate
      @submit.prevent="submit"
    >
      <FormField
        :label="t('console.tokenForm.name')"
        :hint="t('console.tokenForm.nameHint')"
        :error="form.nameError.value ? t(form.nameError.value) : undefined"
      >
        <template #default="field">
          <TextInput
            v-bind="field"
            v-model="form.name.value"
            maxlength="64"
            autocomplete="off"
            required
          />
        </template>
      </FormField>

      <div>
        <span class="text-body mb-1.5 block font-bold" aria-hidden="true">
          {{ t('console.tokenForm.expiry') }}
        </span>
        <div class="max-w-xs">
          <Select
            :label="t('console.tokenForm.expiry')"
            :options="expiryOptions"
            :model-value="form.expiry.value"
            block
            @update:model-value="
              (value) => (form.expiry.value = value as Expiry)
            "
          />
        </div>
      </div>

      <section aria-labelledby="scopes-heading" class="flex flex-col gap-4">
        <div>
          <h2 id="scopes-heading" class="text-title-sm">
            {{ t('console.tokenForm.scopes') }}
          </h2>
          <p class="text-body text-ink-muted mt-1">
            {{ t('console.tokenForm.scopesHint') }}
          </p>
        </div>
        <ApiScopeField
          v-for="scope in form.scopes.value"
          :key="scope.clientId"
          :model-value="form.choices[scope.clientId]!"
          :client-id="scope.clientId"
          :label="scope.label"
          :selectable="scope.selectable"
          :inherited="scope.inherited"
          :error="
            form.scopeErrors.value.includes(scope.clientId)
              ? t('console.tokenForm.errors.rolesRequired')
              : null
          "
          @update:model-value="
            (choice) => (form.choices[scope.clientId] = choice)
          "
        />
        <p class="text-body-sm text-ink-muted">
          {{ t('console.tokenForm.scopesNone') }}
        </p>
      </section>

      <ErrorNotice
        v-if="form.formError.value"
        :message="t(form.formError.value)"
        @retry="submit"
      />

      <div class="flex flex-wrap gap-3">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          :loading="form.submitting.value"
        >
          {{ t('console.tokenForm.submit') }}
        </Button>
        <Button size="lg" href="/tokens">{{
          t('console.tokenForm.cancel')
        }}</Button>
      </div>
    </form>

    <TokenReveal
      v-if="created && revealed"
      v-model:open="revealOpen"
      :value="created.secret"
      :name="created.token.name"
      :permission="revealed.permission"
      :expires="revealed.expires"
      :title="t('console.reveal.title')"
      :warning-lead="t('console.reveal.warningLead')"
      :warning="t('console.reveal.warning')"
      :name-label="t('console.reveal.name')"
      :permission-label="t('console.reveal.access')"
      :expires-label="t('console.reveal.expires')"
      :done-label="t('console.reveal.done')"
      :copy-label="t('console.reveal.copy')"
      :copied-label="t('console.reveal.copied')"
      :copy-failed-label="t('console.reveal.copyFailed')"
    />
  </div>
</template>
