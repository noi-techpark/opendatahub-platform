<script setup lang="ts">
import {
  Button,
  DataTable,
  InlineNotice,
  PageHeader,
  TokenRow,
  type DataTableColumn,
} from '@odh/design-system'
import type { ApiToken } from '@opendatahub/api'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import RevokeDialog from '../components/RevokeDialog.vue'
import TokenAccess from '../components/TokenAccess.vue'
import { iamErrorKey } from '../composables/error-message.ts'
import { useDateFormat } from '../composables/use-date-format.ts'
import { useTokens } from '../composables/use-tokens.ts'
import {
  accessLines,
  expiryState,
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
  expiry: ReturnType<typeof expiryState>
}

const { t } = useMessages()
const formatDate = useDateFormat()
const state = useTokens()

const columns = computed<DataTableColumn[]>(() => [
  { key: 'name', label: t('console.tokens.columns.name'), mobile: 'title' },
  {
    key: 'access',
    label: t('console.tokens.columns.access'),
    mobile: 'field',
  },
  {
    key: 'created',
    label: t('console.tokens.columns.created'),
    mobile: 'hidden',
  },
  {
    key: 'expires',
    label: t('console.tokens.columns.expires'),
    mobile: 'meta',
  },
  {
    key: 'lastUsed',
    label: t('console.tokens.columns.lastUsed'),
    mobile: 'meta',
  },
])

function expiryText(token: ApiToken, meta: boolean): string {
  if (token.expired && token.expiresAt) {
    return t('console.tokens.expires.expired', {
      date: formatDate(token.expiresAt),
    })
  }
  if (!token.expiresAt) {
    return t(
      meta ? 'console.tokens.expires.noExpiry' : 'console.tokens.expires.never',
    )
  }
  const date = formatDate(token.expiresAt)
  return meta ? t('console.tokens.expires.on', { date }) : date
}

function lastUsedText(token: ApiToken, meta: boolean): string {
  if (!token.lastUsedAt) {
    return t(
      meta
        ? 'console.tokens.lastUsed.neverUsed'
        : 'console.tokens.lastUsed.never',
    )
  }
  const date = formatDate(token.lastUsedAt)
  return meta ? t('console.tokens.lastUsed.on', { date }) : date
}

const rows = computed<Row[]>(() =>
  state.tokens.value.map((token) => ({
    id: token.id,
    name: token.name,
    access: accessLines(token, state.apis.value),
    created: formatDate(token.createdAt),
    expires: expiryText(token, false),
    expiresMeta: expiryText(token, true),
    lastUsed: lastUsedText(token, false),
    lastUsedMeta: lastUsedText(token, true),
    expiry: expiryState(token, new Date()),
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

function askRevoke(row: Row): void {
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
    revokeError.value = t(iamErrorKey(error, 'console.tokens.revokeFailed'))
  } finally {
    revokeBusy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      :title="t('console.tokens.title')"
      :description="t('console.tokens.description')"
    >
      <template #actions>
        <Button variant="primary" size="lg" href="/tokens/new">
          {{ t('console.tokens.create') }}
        </Button>
      </template>
    </PageHeader>

    <InlineNotice>{{ t('console.tokens.notStored') }}</InlineNotice>

    <ErrorNotice
      v-if="state.status.value === 'error'"
      :message="t('console.tokens.loadFailed')"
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
      :caption="t('console.tokens.listLabel')"
      :actions-label="t('console.tokens.columns.actions')"
      actions-class="w-28"
    >
      <template #cell-name="{ row }">
        <TokenRow
          :name="row.name"
          :warning="
            row.expiry === 'soon' ? t('console.tokens.expires.soon') : undefined
          "
        />
      </template>
      <template #cell-access="{ row }">
        <TokenAccess :lines="row.access" />
      </template>
      <template #cell-expires="{ row, placement }">
        <span :class="row.expiry === 'expired' ? 'text-danger' : ''">{{
          placement === 'meta' ? row.expiresMeta : row.expires
        }}</span>
      </template>
      <template #cell-lastUsed="{ row, placement }">
        {{ placement === 'meta' ? row.lastUsedMeta : row.lastUsed }}
      </template>
      <template #actions="{ row }">
        <Button
          size="sm"
          variant="danger"
          :aria-label="t('console.tokens.revokeLabel', { name: row.name })"
          @click="askRevoke(row)"
        >
          {{ t('console.tokens.revoke') }}
        </Button>
      </template>
      <template #empty>
        <p id="no-tokens" class="text-ink-muted">
          {{ t('console.tokens.empty') }}
        </p>
      </template>
    </DataTable>

    <RevokeDialog
      v-model:open="revokeOpen"
      :name="revoking?.name ?? ''"
      :busy="revokeBusy"
      :error="revokeError"
      @confirm="confirmRevoke"
    />
  </div>
</template>
