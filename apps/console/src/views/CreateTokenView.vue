<script setup lang="ts">
import {
  Breadcrumb,
  Button,
  EmptyState,
  PageHeader,
  PermissionChecklist,
  Select,
  TextInput,
  TokenReveal,
} from 'opendatahub-vue-design'
import type { CreatedApiToken } from '@opendatahub/api'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ApiPermissionList from '../components/ApiPermissionList.vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import { useTokenForm, type Expiry } from '../composables/use-token-form.ts'
import { addDays, formatDay } from '../format/dates.ts'
import { accessLines } from '../tokens/grants.ts'
import { fieldLabelClass } from '../ui/classes.ts'

const { t } = useMessages()
const router = useRouter()
const form = useTokenForm()

const expiryOptions = computed(() => {
  const now = new Date()
  const on = (days: number) => ({ date: formatDay(addDays(now, days)) })
  return [
    { value: '30', label: t('console.tokenForm.exp30', on(30)) },
    { value: '90', label: t('console.tokenForm.exp90', on(90)) },
    { value: '365', label: t('console.tokenForm.exp365', on(365)) },
    { value: 'never', label: t('console.tokenForm.expNever') },
  ]
})

const grantedLines = computed(() => {
  const items = form.scopes.value.flatMap((scope) => {
    const choice = form.choices[scope.clientId]
    const lines: string[] = []
    if (choice?.mode === 'all') {
      lines.push(t('console.tokenForm.canAll', { api: scope.label }))
    } else if (choice?.mode === 'some' && choice.roles.length > 0) {
      lines.push(
        t('console.tokenForm.canSome', {
          api: scope.label,
          roles: choice.roles.join(', '),
        }),
      )
    }
    if (scope.inherited.length > 0) {
      lines.push(
        t('console.tokenForm.canInherited', {
          api: scope.label,
          roles: scope.inherited.join(', '),
        }),
      )
    }
    return lines
  })
  return items
})

// The value lives only in this ref. It is dropped when the dialog closes or the page goes, and
// is never written to storage, the router state or a log.
const created = ref<CreatedApiToken | null>(null)
const revealOpen = ref(false)

watch(revealOpen, (open) => {
  if (open) return
  created.value = null
  void router.push('/credentials')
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
  const lines = accessLines(token, form.scopes.value)
  return {
    permission:
      lines.length === 0
        ? t('console.reveal.noAccess')
        : lines.map((line) => line.label).join(', '),
    expires: token.expiresAt
      ? formatDay(new Date(token.expiresAt))
      : t('console.reveal.never'),
  }
})
</script>

<template>
  <div class="max-w-form flex flex-col gap-6">
    <PageHeader :title="t('console.tokenForm.title')">
      <template #breadcrumb>
        <Breadcrumb
          size="sm"
          :label="t('console.tokenForm.breadcrumbLabel')"
          :items="[
            { label: t('console.tokenForm.breadcrumb'), href: '/credentials' },
            { label: t('console.tokenForm.title') },
          ]"
        />
      </template>
    </PageHeader>

    <ErrorNotice
      v-if="form.status.value === 'error'"
      :message="t('console.credentials.tokens.loadFailed')"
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
      <div data-tour="token-name">
        <TextInput
          v-model="form.name.value"
          :label="t('console.tokenForm.name')"
          :invalid="form.nameError.value !== null"
          :aria-describedby="
            form.nameError.value ? 'token-name-error' : undefined
          "
          maxlength="64"
          autocomplete="off"
          required
        />
        <p
          v-if="form.nameError.value"
          id="token-name-error"
          role="alert"
          class="text-body-sm text-danger mt-1.5 font-semibold"
        >
          {{ t(form.nameError.value) }}
        </p>
      </div>

      <div class="rounded-control border-line overflow-hidden border">
        <div data-tour="token-permissions" class="p-4">
          <h2 class="text-body-lg font-bold">
            {{ t('console.tokenForm.permissions') }}
          </h2>
          <p class="text-body text-ink-muted mt-0.5">
            {{ t('console.tokenForm.scopesHint') }}
          </p>
          <div class="mt-4 flex flex-col gap-4">
            <template v-if="form.grantable.value.length > 0">
              <ApiPermissionList
                :scopes="form.grantable.value"
                :choices="form.choices"
                :errors="form.scopeErrors.value"
                @update:choice="
                  (clientId, choice) => (form.choices[clientId] = choice)
                "
              />
              <p class="text-body-sm text-ink-muted">
                {{ t('console.tokenForm.scopesNone') }}
              </p>
            </template>
            <EmptyState v-else>
              {{ t('console.tokenForm.scopesEmpty') }}
            </EmptyState>
          </div>
        </div>
        <div class="border-line bg-surface-sunken border-t p-4">
          <PermissionChecklist
            v-if="grantedLines.length > 0"
            :title="t('console.tokenForm.can')"
            :items="grantedLines"
          />
          <section v-else>
            <h3 class="text-body font-bold">
              {{ t('console.tokenForm.can') }}
            </h3>
            <p class="text-body text-ink-muted mt-2.5">
              {{
                form.grantable.value.length > 0
                  ? t('console.tokenForm.canNone')
                  : t('console.tokenForm.scopesNone')
              }}
            </p>
          </section>
        </div>
        <div data-tour="token-expiration" class="border-line border-t p-4">
          <span :class="[fieldLabelClass, 'block']" aria-hidden="true">{{
            t('console.tokenForm.expiration')
          }}</span>
          <div class="mt-2 max-w-xs">
            <Select
              :label="t('console.tokenForm.expiration')"
              block
              :options="expiryOptions"
              :model-value="form.expiry.value"
              @update:model-value="
                (value) => (form.expiry.value = value as Expiry)
              "
            />
          </div>
          <p class="text-body-sm text-ink-muted mt-2">
            {{ t('console.tokenForm.personal') }}
          </p>
        </div>
      </div>

      <ErrorNotice
        v-if="form.formError.value"
        :message="t(form.formError.value)"
        @retry="submit"
      />

      <div>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          data-tour="token-submit"
          :loading="form.submitting.value"
        >
          {{ t('console.tokenForm.submit') }}
        </Button>
      </div>
    </form>

    <TokenReveal
      v-if="created && revealed"
      v-model:open="revealOpen"
      tour="token-reveal"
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
      :close-label="t('common.close')"
    />
  </div>
</template>
