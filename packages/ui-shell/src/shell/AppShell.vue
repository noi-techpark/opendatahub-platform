<script setup lang="ts">
import { AppShell as AppShellLayout, type NavItem } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { useLocaleSync } from '../locale/use-locale-sync.ts'
import EnvironmentBadge from './EnvironmentBadge.vue'
import ErrorBoundary from './ErrorBoundary.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import SessionExpired from './SessionExpired.vue'
import SessionNotice from './SessionNotice.vue'
import UserControls from './UserControls.vue'

const props = withDefaults(
  defineProps<{
    /** Already translated; shown under the brand in the wordmark. */
    appName: string
    config: Pick<AppConfig, 'badge' | 'iamUrl'>
    navItems?: NavItem[]
    /** Clears a failure shown in the main region when it changes; the router's full path. */
    resetKey?: string | number
  }>(),
  {
    navItems: () => [],
    resetKey: undefined,
  },
)

const { t } = useMessages()
const language = useLocaleSync(props.config)
</script>

<template>
  <AppShellLayout
    :product-name="`${t('shell.brand')} / ${appName}`"
    :nav-items="navItems"
    :logo-alt="t('shell.brand')"
    :menu-label="t('shell.navigation.menu')"
    :nav-label="t('shell.navigation.label')"
    :skip-label="t('shell.navigation.skipToContent')"
  >
    <template v-if="config.badge" #environment>
      <EnvironmentBadge :badge="config.badge" />
    </template>
    <template #actions="{ placement }">
      <LanguageSwitch />
      <UserControls :placement="placement" :config="config" />
    </template>
    <template #notices>
      <SessionNotice
        :language-save-failed="language.saveFailed.value"
        @retry-language="language.retry()"
      />
      <SessionExpired />
    </template>
    <ErrorBoundary :reset-key="resetKey">
      <slot />
    </ErrorBoundary>
  </AppShellLayout>
</template>
