<script setup lang="ts">
import { provideLinkComponent } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell, useSiteNav } from '@opendatahub/ui-shell'
import { watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { pageTitle } from './composables/use-page-title.ts'

const props = defineProps<{ config: AppConfig }>()

provideLinkComponent(RouterLink)

const { t } = useMessages()
const route = useRoute()
const appName = () => t('discovery.appName')

const navItems = useSiteNav(props.config, () => ({
  to: '/',
  current:
    route.path === '/' ||
    route.path.startsWith('/datasets') ||
    route.path.startsWith('/distributions'),
}))

watchEffect(() => {
  const product = `${t('shell.brand')} ${appName()}`
  document.title = pageTitle.value ? `${pageTitle.value} · ${product}` : product
})
</script>

<template>
  <AppShell
    layout="site"
    with-console-link
    :app-name="appName()"
    :config="config"
    :nav-items="navItems"
    :reset-key="route.fullPath"
  >
    <RouterView />
  </AppShell>
</template>
