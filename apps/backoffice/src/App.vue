<script setup lang="ts">
import { provideLinkComponent, type NavItem } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell, HelpLinks } from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useRoles } from './composables/use-roles.ts'
import { navGroups } from './navigation/sections.ts'

defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
const { roles } = useRoles()
provideLinkComponent(RouterLink)

const appName = () => t('backoffice.appName')

const navItems = computed<NavItem[]>(() => [
  {
    label: t('backoffice.modules.catalog'),
    to: '/catalog',
    current: route.path.startsWith('/catalog'),
  },
])
const groups = computed(() => navGroups(roles.value, route.path, t))
const currentLabel = computed(
  () =>
    groups.value.flatMap((group) => group.items).find((item) => item.current)
      ?.label ?? appName(),
)

watchEffect(() => {
  const page = route.meta.titleKey ? `${t(route.meta.titleKey)} · ` : ''
  document.title = `${page}${t('shell.brand')} ${appName()}`
})
</script>

<template>
  <AppShell
    :layout="route.meta.frame ?? 'account'"
    :app-name="appName()"
    :config="config"
    :nav-items="navItems"
    :groups="groups"
    :current-label="currentLabel"
    :reset-key="route.fullPath"
  >
    <RouterView />
    <template #nav-footer>
      <HelpLinks :docs-url="config.docsUrl" :help-email="config.helpEmail" />
    </template>
  </AppShell>
</template>
