<script setup lang="ts">
import { provideLinkComponent } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useSessionState } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import {
  AppShell,
  HelpLinks,
  SignInRequiredPage,
  useSiteNav,
} from '@opendatahub/ui-shell'
import { watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useAccountNav } from './nav/use-account-nav.ts'

const props = defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
const { signedIn } = useSessionState()
const nav = useAccountNav()
provideLinkComponent(RouterLink)
const appName = () => t('shell.navigation.console')

const navItems = useSiteNav(props.config)

watchEffect(() => {
  document.title = `${t('shell.brand')} ${appName()}`
})
</script>

<template>
  <AppShell
    :layout="route.meta.frame ?? 'account'"
    :app-name="appName()"
    account-href="/profile"
    :config="config"
    :nav-items="navItems"
    :groups="nav.groups.value"
    :current-label="nav.currentLabel.value"
    :reset-key="route.fullPath"
  >
    <SignInRequiredPage v-if="route.meta.requiresSignIn && !signedIn" />
    <RouterView v-else />
    <template #nav-footer>
      <HelpLinks :docs-url="config.docsUrl" :help-email="config.helpEmail" />
    </template>
  </AppShell>
</template>
