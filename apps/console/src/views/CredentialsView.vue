<script setup lang="ts">
import {
  ActionMenu,
  Button,
  DataTable,
  PageHeader,
  Tag,
  TierCard,
  TokenRow,
  useMediaQuery,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { EyeOff } from '@lucide/vue'
import type { ApiToken } from '@opendatahub/api'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { useAccess } from '@opendatahub/identity/vue'
import { computed, ref } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import RevokeDialog from '../components/RevokeDialog.vue'
import { iamErrorKey } from '../composables/error-message.ts'
import { useRelativeTime } from '../composables/use-relative-time.ts'
import { useTokens } from '../composables/use-tokens.ts'
import { formatDay } from '../format/dates.ts'
import {
  accessLines,
  expiryState,
  type ExpiryState,
  type TokenAccessLine,
} from '../tokens/grants.ts'

type Row = {
  id: string
  name: string
  access: TokenAccessLine[]
  created: string
  expires: string
  expiresMeta: string
  lastUsed: string
  lastUsedMeta: string
  expiry: ExpiryState
}

const { t } = useMessages()
// The tier list scrolls below `lg`, where the keyboard needs to reach it.
const isDesktop = useMediaQuery('(min-width: 1024px)')
const relative = useRelativeTime()
const state = useTokens()
const access = useAccess()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('console.credentials.tokens.columns.name'),
    class: 'w-[26%]',
    mobile: 'title',
  },
  {
    key: 'created',
    label: t('console.credentials.tokens.columns.created'),
    mobile: 'hidden',
  },
  {
    key: 'expires',
    label: t('console.credentials.tokens.columns.expires'),
    mobile: 'meta',
  },
  {
    key: 'lastUsed',
    label: t('console.credentials.tokens.columns.lastUsed'),
    mobile: 'meta',
  },
  {
    key: 'access',
    label: t('console.credentials.tokens.columns.permissions'),
    mobile: 'field',
  },
  {
    key: 'value',
    label: t('console.credentials.tokens.columns.value'),
    mobile: 'hidden',
  },
])

function expiresText(token: ApiToken, meta: boolean): string {
  if (token.expired && token.expiresAt) {
    return t('console.credentials.tokens.expired', {
      date: formatDay(new Date(token.expiresAt)),
    })
  }
  if (!token.expiresAt) {
    return t(
      meta
        ? 'console.credentials.tokens.noExpiry'
        : 'console.credentials.tokens.never',
    )
  }
  const date = formatDay(new Date(token.expiresAt))
  return meta ? t('console.credentials.tokens.expiresOn', { date }) : date
}

function usedText(token: ApiToken, meta: boolean): string {
  if (!token.lastUsedAt) {
    return t(
      meta
        ? 'console.credentials.tokens.neverUsed'
        : 'console.credentials.tokens.never',
    )
  }
  const when = relative(token.lastUsedAt)
  return meta ? t('console.credentials.tokens.usedOn', { date: when }) : when
}

const rows = computed<Row[]>(() =>
  state.tokens.value.map((token) => ({
    id: token.id,
    name: token.name,
    access: accessLines(token, state.apis.value),
    created: formatDay(new Date(token.createdAt)),
    expires: expiresText(token, false),
    expiresMeta: expiresText(token, true),
    lastUsed: usedText(token, false),
    lastUsedMeta: usedText(token, true),
    expiry: expiryState(token, new Date()),
  })),
)

const tiers = computed(() =>
  (access.data.value ?? []).map((api) => ({
    name: api.label,
    price:
      api.roles.length === 1
        ? t('console.credentials.access.oneRole')
        : t('console.credentials.access.roles', { count: api.roles.length }),
    rows: api.roles.map((role) => ({
      label: role.name,
      value: true,
      ...(role.inherited
        ? { suffix: t('console.credentials.access.inherited') }
        : {}),
    })),
  })),
)

const revoking = ref<Row | null>(null)
const revokeOpen = computed({
  get: () => revoking.value !== null,
  set: (open) => {
    if (!open) revoking.value = null
  },
})
const revokeBusy = ref(false)
const revokeError = ref<string | null>(null)

function onAction(row: Row, action: string): void {
  if (action !== 'revoke') return
  revokeError.value = null
  revoking.value = row
}

async function confirmRevoke(): Promise<void> {
  const row = revoking.value
  if (!row) return
  revokeBusy.value = true
  try {
    await state.revoke(row.id)
    revoking.value = null
  } catch (error) {
    revokeError.value = t(
      iamErrorKey(error, 'console.credentials.tokens.revokeFailed'),
    )
  } finally {
    revokeBusy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-10">
    <PageHeader :title="t('console.credentials.title')">
      <template #actions>
        <Button variant="primary" size="lg" href="/credentials/new">
          {{ t('console.credentials.create') }}
        </Button>
      </template>
    </PageHeader>

    <section aria-labelledby="access-level">
      <div
        class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"
      >
        <h2 id="access-level" class="text-title-sm">
          {{ t('console.credentials.access.title') }}
        </h2>
        <p class="text-body text-ink-muted">
          {{ t('console.credentials.access.hint') }}
        </p>
      </div>
      <ul
        v-if="tiers.length > 0"
        class="-mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:-mx-10 md:scroll-px-10 md:px-10 lg:mx-0 lg:grid lg:scroll-px-0 lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0"
        :aria-label="t('console.credentials.access.title')"
        :tabindex="isDesktop ? undefined : 0"
      >
        <li
          v-for="tier in tiers"
          :key="tier.name"
          class="w-[min(85%,320px)] shrink-0 snap-start md:w-[min(48%,320px)] lg:w-auto"
        >
          <TierCard
            v-bind="tier"
            :included-label="t('console.credentials.access.included')"
            :not-included-label="t('console.credentials.access.notIncluded')"
          />
        </li>
      </ul>
      <p v-else-if="access.ready.value" class="text-body text-ink-muted mt-4">
        {{ t('console.credentials.access.empty') }}
      </p>
    </section>

    <section aria-labelledby="tokens" class="flex flex-col gap-3.5">
      <h2 id="tokens" class="text-title-sm">
        {{ t('console.credentials.tokens.title') }}
      </h2>
      <div
        class="rounded-control border-line bg-surface-sunken text-body flex items-start gap-3 border px-[14px] py-3"
      >
        <EyeOff class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <I18nT keypath="console.credentials.tokens.notStored" tag="p">
          <template #once
            ><strong>{{
              t('console.credentials.tokens.notStoredOnce')
            }}</strong></template
          >
        </I18nT>
      </div>

      <ErrorNotice
        v-if="state.status.value === 'error'"
        :message="t('console.credentials.tokens.loadFailed')"
        @retry="state.load"
      />
      <p
        v-else-if="state.status.value === 'loading'"
        class="text-ink-muted"
        role="status"
      >
        {{ t('common.loading') }}
      </p>
      <DataTable
        v-else
        :columns="columns"
        :rows="rows"
        row-key="id"
        :caption="t('console.credentials.tokens.listLabel')"
        :actions-label="t('console.credentials.tokens.columns.actions')"
      >
        <template #cell-name="{ row }">
          <TokenRow
            :name="row.name"
            :warning="
              row.expiry === 'soon'
                ? t('console.credentials.tokens.expiresSoon')
                : undefined
            "
          />
        </template>
        <template #cell-created="{ value }">
          <span class="text-ink-muted">{{ value }}</span>
        </template>
        <template #cell-expires="{ row, placement }">
          <span :class="row.expiry === 'expired' ? 'text-danger' : ''">{{
            placement === 'meta' ? row.expiresMeta : row.expires
          }}</span>
        </template>
        <template #cell-lastUsed="{ row, placement }">
          <span :class="placement === 'cell' ? 'text-ink-muted' : ''">{{
            placement === 'meta' ? row.lastUsedMeta : row.lastUsed
          }}</span>
        </template>
        <template #cell-access="{ row }">
          <p v-if="row.access.length === 0" class="text-ink-muted">
            {{ t('console.credentials.tokens.noRoles') }}
          </p>
          <ul v-else class="flex flex-col gap-1.5">
            <li
              v-for="line in row.access"
              :key="line.clientId"
              class="flex flex-wrap items-center gap-x-2 gap-y-1"
            >
              <Tag tone="dark" class="whitespace-nowrap">{{ line.label }}</Tag>
              <span class="text-body-sm text-ink-muted">{{
                line.followsAll
                  ? t('console.credentials.tokens.allRoles')
                  : line.roles.join(', ')
              }}</span>
            </li>
          </ul>
        </template>
        <template #cell-value>
          <span class="text-body-sm text-ink-muted">{{
            t('console.credentials.tokens.valueNotStored')
          }}</span>
        </template>
        <template #actions="{ row }">
          <ActionMenu
            :label="
              t('console.credentials.tokens.actionsFor', { name: row.name })
            "
            :items="[
              {
                value: 'revoke',
                label: t('console.credentials.tokens.revoke'),
                tone: 'danger',
              },
            ]"
            @select="(action) => onAction(row, action)"
          />
        </template>
        <template #empty>
          <p id="no-tokens" class="text-ink-muted">
            {{ t('console.credentials.tokens.empty') }}
          </p>
        </template>
      </DataTable>
    </section>

    <RevokeDialog
      v-model:open="revokeOpen"
      :name="revoking?.name ?? ''"
      :busy="revokeBusy"
      :error="revokeError"
      @confirm="confirmRevoke"
    />
  </div>
</template>
