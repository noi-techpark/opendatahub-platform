<script setup lang="ts">
import { provideLinkComponent } from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import { useSessionState } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import {
  AppShell,
  HelpLinks,
  SignInRequiredPage,
  useSiteNav,
} from '@opendatahub/ui-shell'
import { computed, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useRoles } from './composables/use-roles.ts'
import { navGroups } from './navigation/sections.ts'
import { denialOf } from './router/denial.ts'
import NoAccessView from './views/NoAccessView.vue'

const props = defineProps<{ config: AppConfig }>()

const { t } = useMessages()
const route = useRoute()
const denial = denialOf(useRouter())
const { signedIn } = useSessionState()
const { roles } = useRoles()
provideLinkComponent(RouterLink)

const appName = () => t('backoffice.appName')

const navItems = useSiteNav(props.config)
const groups = computed(() => navGroups(roles.value, route.path, t))
const currentLabel = computed(
  () =>
    groups.value.flatMap((group) => group.items).find((item) => item.current)
      ?.label ?? appName(),
)

watchEffect(() => {
  const titleKey = denial.value
    ? 'backoffice.noAccess.title'
    : route.meta.titleKey
  const page = titleKey ? `${t(titleKey)} · ` : ''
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
    <SignInRequiredPage v-if="route.meta.requiresSignIn && !signedIn" />
    <NoAccessView v-else-if="denial" :denial="denial" />
    <RouterView v-else />
    <template #nav-footer>
      <HelpLinks :docs-url="config.docsUrl" :help-email="config.helpEmail" />
    </template>
  </AppShell>
</template>
