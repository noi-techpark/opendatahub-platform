<script setup lang="ts">
import { provideLinkComponent, type NavItem } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell } from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { pageTitle } from './composables/use-page-title.ts'

defineProps<{ config: AppConfig }>()

provideLinkComponent(RouterLink)

const { t } = useMessages()
const route = useRoute()
const appName = () => t('discovery.appName')

const navItems = computed<NavItem[]>(() => [
  {
    label: t('discovery.nav.datasets'),
    to: '/datasets',
    current:
      route.path.startsWith('/datasets') ||
      route.path.startsWith('/distributions'),
  },
])

watchEffect(() => {
  const product = `${t('shell.brand')} ${appName()}`
  document.title = pageTitle.value ? `${pageTitle.value} · ${product}` : product
})
</script>

<template>
  <AppShell
    layout="site"
    :app-name="appName()"
    :config="config"
    :nav-items="navItems"
    :reset-key="route.fullPath"
  >
    <RouterView />
  </AppShell>
</template>
