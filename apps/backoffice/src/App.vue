<script setup lang="ts">
import { provideLinkComponent, type NavItem } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell } from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
provideLinkComponent(RouterLink)

const appName = () => t('shell.navigation.backoffice')

// One module today; the header lists modules, each module its own sections.
const navItems = computed<NavItem[]>(() => [
  {
    label: t('backoffice.modules.catalog'),
    to: '/catalog',
    current: route.path.startsWith('/catalog'),
  },
])

watchEffect(() => {
  const page = route.meta.titleKey ? `${t(route.meta.titleKey)} · ` : ''
  document.title = `${page}${t('shell.brand')} ${appName()}`
})
</script>

<template>
  <AppShell
    :app-name="appName()"
    :config="config"
    :nav-items="navItems"
    :reset-key="route.fullPath"
  >
    <RouterView />
  </AppShell>
</template>
