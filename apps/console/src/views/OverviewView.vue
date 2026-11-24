<script setup lang="ts">
import { Button, PageHeader, Panel, SmartLink } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import RoleTags from '../components/RoleTags.vue'
import { useOverview } from '../composables/use-overview.ts'

const { t } = useMessages()
const overview = useOverview()

const linkClass =
  'font-bold text-ink underline underline-offset-2 hover:text-ink-muted'

function hostOf(url: string): string {
  return new URL(url).host
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <template v-if="overview.signedIn.value">
      <PageHeader
        :title="t('console.overview.greeting', { name: overview.name.value })"
        :description="t('console.overview.description')"
      />

      <ErrorNotice
        v-if="overview.failed.value"
        :message="t('console.overview.loadFailed')"
        @retry="overview.reload"
      />

      <section aria-labelledby="tools-heading" class="flex flex-col gap-4">
        <h2 id="tools-heading" class="text-title-md">
          {{ t('console.overview.tools') }}
        </h2>
        <ul v-if="overview.tools.value.length > 0" class="flex flex-wrap gap-4">
          <li
            v-for="tool in overview.tools.value"
            :key="tool.id"
            class="border-line bg-surface rounded-control flex flex-col items-start gap-2 border p-4"
          >
            <Button variant="primary" :href="tool.url">{{ tool.label }}</Button>
            <span class="text-body-sm text-ink-muted">{{
              hostOf(tool.url)
            }}</span>
          </li>
        </ul>
        <p
          v-else-if="overview.toolsReady.value"
          class="text-body-lg text-ink-muted"
        >
          {{ t('console.overview.noTools') }}
        </p>
        <p
          v-else-if="!overview.failed.value"
          class="text-ink-muted"
          role="status"
        >
          {{ t('common.loading') }}
        </p>
      </section>

      <section aria-labelledby="access-heading" class="flex flex-col gap-4">
        <div>
          <h2 id="access-heading" class="text-title-md">
            {{ t('console.overview.access.title') }}
          </h2>
          <p class="text-body text-ink-muted mt-1">
            {{ t('console.overview.access.description') }}
          </p>
        </div>
        <ul
          v-if="overview.access.value.length > 0"
          class="grid gap-4 sm:grid-cols-2"
        >
          <li v-for="api in overview.access.value" :key="api.clientId">
            <Panel :title="api.label" :heading-level="3">
              <RoleTags
                :roles="api.roles.map((role) => role.name)"
                :inherited="
                  api.roles
                    .filter((role) => role.inherited)
                    .map((role) => role.name)
                "
                :inherited-title="t('console.overview.access.inherited')"
              />
            </Panel>
          </li>
        </ul>
        <p
          v-else-if="overview.accessReady.value"
          class="text-body-lg text-ink-muted"
        >
          {{ t('console.overview.access.empty') }}
          <SmartLink
            v-if="overview.isNewcomer.value"
            href="/first-access"
            :class="linkClass"
          >
            {{ t('console.overview.account.firstAccess') }}
          </SmartLink>
        </p>
      </section>

      <section aria-labelledby="account-heading" class="flex flex-col gap-4">
        <h2 id="account-heading" class="text-title-md">
          {{ t('console.overview.account.title') }}
        </h2>
        <ul class="grid gap-4 sm:grid-cols-2">
          <li>
            <Panel>
              <SmartLink href="/settings" :class="linkClass">{{
                t('console.overview.account.settings')
              }}</SmartLink>
              <p class="text-body text-ink-muted mt-1">
                {{ t('console.overview.account.settingsBody') }}
              </p>
            </Panel>
          </li>
          <li>
            <Panel>
              <SmartLink href="/tokens" :class="linkClass">{{
                t('console.overview.account.tokens')
              }}</SmartLink>
              <p class="text-body text-ink-muted mt-1">
                {{ t('console.overview.account.tokensBody') }}
              </p>
            </Panel>
          </li>
        </ul>
      </section>
    </template>
    <PageHeader
      v-else
      :title="t('console.overview.title')"
      :description="t('console.overview.signedOut')"
    />
  </div>
</template>
