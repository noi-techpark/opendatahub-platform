<script setup lang="ts">
import { provideLinkComponent } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell, HelpLinks } from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useAccountNav } from './nav/use-account-nav.ts'

const props = defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
const nav = useAccountNav()
provideLinkComponent(RouterLink)
const appName = () => t('shell.navigation.console')

const navItems = computed(() => [
  { label: t('console.header.datasets'), href: props.config.appUrls.discovery },
  { label: t('console.header.about'), href: 'https://opendatahub.com' },
  { label: t('console.header.apiDocs'), href: props.config.docsUrl },
])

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
    <RouterView />
    <template #nav-footer>
      <HelpLinks :docs-url="config.docsUrl" :help-email="config.helpEmail" />
    </template>
  </AppShell>
</template>
