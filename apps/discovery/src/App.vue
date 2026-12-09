<script setup lang="ts">
import { provideLinkComponent } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell, TourPrompt, useSiteNav } from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { pageTitle } from './composables/use-page-title.ts'

const props = defineProps<{ config: AppConfig }>()

provideLinkComponent(RouterLink)

const { t } = useMessages()
const route = useRoute()
const appName = () => t('discovery.appName')

const siteNav = useSiteNav(props.config, () => ({
  to: '/',
  current:
    route.path === '/' ||
    route.path.startsWith('/collections') ||
    route.path.startsWith('/datasets'),
}))

// Discovery alone lists its changelog, after Collections.
const navItems = computed(() => {
  const [collections, ...rest] = siteNav.value
  const changelog = {
    label: t('changelog.title'),
    to: '/changelog',
    current: route.path.startsWith('/changelog'),
  }
  return collections ? [collections, changelog, ...rest] : [changelog]
})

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
    <template v-if="route.path === '/'" #notices>
      <TourPrompt />
    </template>
  </AppShell>
</template>
