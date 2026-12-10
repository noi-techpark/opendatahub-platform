<script setup lang="ts">
import { provideLinkComponent } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useSessionState } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import {
  AppShell,
  HelpLinks,
  SignInGate,
  useSiteNav,
} from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useAccountNav } from './nav/use-account-nav.ts'

const props = defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
const { status } = useSessionState()
const nav = useAccountNav()
provideLinkComponent(RouterLink)
const appName = () => t('shell.navigation.console')

const navItems = useSiteNav(props.config)
// A visitor who is not signed in has no account area to be in: the pin link's sign-in page is a site page.
const layout = computed(() =>
  route.path === '/pin' && status.value === 'signed-out'
    ? 'site'
    : (route.meta.frame ?? 'account'),
)

watchEffect(() => {
  document.title = `${t('shell.brand')} ${appName()}`
})
</script>

<template>
  <AppShell
    :layout="layout"
    with-tour-entry
    :app-name="appName()"
    account-href="/profile"
    :config="config"
    :nav-items="navItems"
    :groups="nav.groups.value"
    :current-label="nav.currentLabel.value"
    :reset-key="route.path"
  >
    <SignInGate
      :required="Boolean(route.meta.requiresSignIn) && route.path !== '/pin'"
    >
      <RouterView />
    </SignInGate>
    <template #nav-footer="{ close }">
      <HelpLinks
        :docs-url="config.docsUrl"
        :help-email="config.helpEmail"
        :close="close"
      />
    </template>
  </AppShell>
</template>
