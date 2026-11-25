<script setup lang="ts">
import { Button, PageHeader, SmartLink, TokenRow } from '@odh/design-system'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import { useOverview } from '../composables/use-overview.ts'
import { useTokens } from '../composables/use-tokens.ts'
import { daysBetween, formatMonth } from '../format/dates.ts'
import { descriptionOf } from '../format/description.ts'
import { wordmarkOf } from '../format/wordmark.ts'
import {
  eyebrowClass,
  linkClass,
  panelClass,
  underlinedLinkClass,
} from '../ui/classes.ts'
import type { ApiToken } from '@opendatahub/api'

const { t } = useMessages()
const locale = useLocale()
const overview = useOverview()
const tokens = useTokens({ withApis: false })

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

const accessSummary = computed(() => {
  const apis = overview.access.value
  const roleCount = apis.reduce((sum, api) => sum + api.roles.length, 0)
  return {
    count: apis.length,
    kpi:
      apis.length === 0
        ? t('console.overview.access.none')
        : apis.length === 1
          ? t('console.overview.access.apisOne')
          : t('console.overview.access.apis', { count: apis.length }),
    roles:
      roleCount === 1
        ? t('console.overview.access.rolesOne')
        : t('console.overview.access.roles', { count: roleCount }),
  }
})

const listedTokens = computed(() =>
  tokens.tokens.value.slice(0, 5).map((token) => ({
    id: token.id,
    name: token.name,
    ...expiryOf(token),
  })),
)

function expiryOf(token: ApiToken): {
  meta: string
  tone: 'default' | 'danger'
} {
  const none = {
    meta: t('console.overview.tokens.expires.noExpiry'),
    tone: 'default' as const,
  }
  if (token.expired) {
    return {
      meta: t('console.overview.tokens.expires.expired'),
      tone: 'danger',
    }
  }
  if (!token.expiresAt) return none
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
</script>

<template>
  <div class="flex flex-col gap-8">
    <template v-if="overview.signedIn.value">
      <PageHeader
        :title="
          t('console.overview.welcome', { name: overview.firstName.value })
        "
      />

      <ErrorNotice
        v-if="overview.failed.value"
        :message="t('console.overview.loadFailed')"
        @retry="overview.reload"
      />
      <section aria-labelledby="my-tools">
        <h2 id="my-tools" :class="eyebrowClass">
          {{ t('console.overview.tools.heading') }}
        </h2>
        <ul
          v-if="overview.tools.value.length > 0"
          class="mt-3 grid gap-5 sm:grid-cols-2"
        >
          <li
            v-for="tool in overview.tools.value"
            :key="tool.id"
            :class="[panelClass, 'flex flex-col gap-3.5 p-[23px]']"
          >
            <span
              class="border-primary text-eyebrow-lg inline-block w-fit border-2 px-2 py-1 uppercase leading-none"
            >
              <span
                v-for="line in wordmarkOf(tool.label)"
                :key="line"
                class="block"
                >{{ line }}</span
              >
            </span>
            <p class="text-ui text-ink-muted">
              {{
                descriptionOf(tool.description, locale.current.value) ??
                hostOf(tool.url)
              }}
            </p>
            <div
              class="mt-auto flex flex-wrap items-center justify-end gap-3 pt-1"
            >
              <Button
                variant="primary"
                :href="tool.url"
                :aria-label="`${t('console.overview.tools.open')} ${tool.label}`"
              >
                {{ t('console.overview.tools.open') }} ↗
              </Button>
            </div>
          </li>
        </ul>
        <p
          v-else-if="overview.toolsReady.value"
          class="text-body-lg text-ink-muted mt-3"
        >
          {{ t('console.overview.tools.empty') }}
        </p>
        <p
          v-else-if="!overview.failed.value"
          class="text-ink-muted mt-3"
          role="status"
        >
          {{ t('common.loading') }}
        </p>
      </section>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div class="flex min-w-0 flex-col gap-4">
          <section
            :class="[
              panelClass,
              'flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-[21px]',
            ]"
          >
            <div>
              <p class="text-body-sm text-ink-muted">
                {{ t('console.overview.access.label') }}
              </p>
              <p class="text-body-lg text-ink-muted mt-1.5">
                <strong class="text-kpi text-ink">{{
                  accessSummary.kpi
                }}</strong>
                <template v-if="accessSummary.count > 0">
                  · {{ accessSummary.roles }}</template
                >
              </p>
              <SmartLink
                v-if="overview.isNewcomer.value"
                href="/first-access"
                :class="[underlinedLinkClass, 'text-body mt-2 inline-block']"
                >{{ t('console.overview.access.firstAccess') }}</SmartLink
              >
            </div>
            <SmartLink href="/credentials" :class="[linkClass, 'text-body']"
              >{{ t('console.overview.access.view') }} →</SmartLink
            >
          </section>
        </div>

        <section :class="[panelClass, 'self-start p-[21px]']">
          <h2 class="text-heading">
            {{ t('console.overview.tokens.title') }}
          </h2>
          <ErrorNotice
            v-if="tokens.status.value === 'error'"
            class="mt-3"
            :message="t('console.overview.tokens.loadFailed')"
            @retry="tokens.load"
          />
          <p
            v-else-if="tokens.status.value === 'loading'"
            class="text-ink-muted mt-3"
            role="status"
          >
            {{ t('common.loading') }}
          </p>
          <p
            v-else-if="listedTokens.length === 0"
            class="text-body text-ink-muted mt-3.5"
          >
            {{ t('console.overview.tokens.empty') }}
          </p>
          <ul v-else class="divide-line border-line mt-3.5 divide-y border-y">
            <li v-for="token in listedTokens" :key="token.id" class="py-2.5">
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
            :class="[linkClass, 'text-body mt-3.5 inline-block']"
            >{{ t('console.overview.tokens.viewAll') }} →</SmartLink
          >
        </section>
      </div>
    </template>
    <PageHeader
      v-else
      :title="t('console.overview.title')"
      :description="t('console.overview.signedOut')"
    />
  </div>
</template>
