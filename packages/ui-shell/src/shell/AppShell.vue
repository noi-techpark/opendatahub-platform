<script setup lang="ts">
import { AppHeader, container, type NavItem } from '@odh/design-system'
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
    /** Opens a tool or the account page; a test seam, a full page load by default. */
    navigate?: (url: string) => void
  }>(),
  {
    navItems: () => [],
    resetKey: undefined,
    navigate: (url: string) => window.location.assign(url),
  },
)

const { t } = useMessages()
const language = useLocaleSync(props.config)
</script>

<template>
  <div class="bg-surface text-ink flex min-h-screen flex-col">
    <a
      href="#main"
      class="focus:bg-surface sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:p-2"
    >
      {{ t('shell.navigation.skipToContent') }}
    </a>
    <div v-if="config.badge" class="border-line bg-warning-soft border-b py-1">
      <div :class="container">
        <EnvironmentBadge :badge="config.badge" />
      </div>
    </div>
    <AppHeader
      :product-name="`${t('shell.brand')} / ${appName}`"
      :nav-items="navItems"
      :logo-alt="t('shell.brand')"
      :menu-label="t('shell.navigation.menu')"
      :nav-label="t('shell.navigation.label')"
    >
      <template #actions="{ placement }">
        <LanguageSwitch />
        <UserControls
          :placement="placement"
          :config="config"
          :navigate="navigate"
        />
      </template>
    </AppHeader>
    <SessionNotice
      :language-save-failed="language.saveFailed.value"
      @retry-language="language.retry()"
    />
    <SessionExpired />
    <main id="main" tabindex="-1" class="flex-1 outline-none">
      <ErrorBoundary :reset-key="resetKey">
        <slot />
      </ErrorBoundary>
    </main>
  </div>
</template>
