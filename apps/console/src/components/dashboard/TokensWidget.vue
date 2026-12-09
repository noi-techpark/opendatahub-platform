<script setup lang="ts">
import { SmartLink, TokenRow } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import ErrorNotice from '../ErrorNotice.vue'
import { useFailureText } from '../../composables/use-failure-text.ts'
import { useTokens } from '../../composables/use-tokens.ts'
import { daysBetween, formatMonth } from '../../format/dates.ts'
import { linkClass } from '../../ui/classes.ts'
import type { ApiToken } from '@opendatahub/api'

// Four rows, the note and the link fit the standard dashboard's four-row tile without scrolling.
const SHOWN = 4

const { t } = useMessages()
const tokens = useTokens({ withApis: false })
const failureText = useFailureText()
const failure = computed(() => failureText(tokens.failure.value))

function expiryOf(token: ApiToken): {
  meta: string
  tone: 'default' | 'danger'
} {
  if (token.expired) {
    return {
      meta: t('console.overview.tokens.expires.expired'),
      tone: 'danger',
    }
  }
  if (!token.expiresAt) {
    return {
      meta: t('console.overview.tokens.expires.noExpiry'),
      tone: 'default',
    }
  }
  const end = new Date(token.expiresAt)
  const days = daysBetween(new Date(), end)
  if (days <= 1) {
    return {
      meta: t('console.overview.tokens.expires.tomorrow'),
      tone: 'danger',
    }
  }
  if (days <= 14) {
    return {
      meta: t('console.overview.tokens.expires.inDays', { days }),
      tone: 'danger',
    }
  }
  return {
    meta: t('console.overview.tokens.expires.on', { date: formatMonth(end) }),
    tone: 'default',
  }
}

const listed = computed(() =>
  tokens.tokens.value.slice(0, SHOWN).map((token) => ({
    id: token.id,
    name: token.name,
    ...expiryOf(token),
  })),
)
</script>

<template>
  <div class="flex h-full flex-col p-4">
    <ErrorNotice
      v-if="tokens.status.value === 'error'"
      :message="t('console.overview.tokens.loadFailed')"
      :reason="failure.reason"
      :detail="failure.detail"
      @retry="tokens.load"
    />
    <p
      v-else-if="tokens.status.value === 'loading'"
      class="text-ink-muted"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p v-else-if="listed.length === 0" class="text-body text-ink-muted">
      {{ t('console.overview.tokens.empty') }}
    </p>
    <ul v-else class="divide-line border-line divide-y border-y">
      <li v-for="token in listed" :key="token.id" class="py-2.5">
        <TokenRow
          :name="token.name"
          :meta="token.meta"
          :meta-tone="token.tone"
        />
      </li>
    </ul>
    <p class="text-body-sm text-ink-muted mt-3">
      {{ t('console.overview.tokens.notStored') }}
    </p>
    <SmartLink
      href="/credentials"
      :class="[linkClass, 'text-body mt-auto pt-3']"
      >{{ t('console.overview.tokens.viewAll') }} →</SmartLink
    >
  </div>
</template>
