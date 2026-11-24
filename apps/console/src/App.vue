<script setup lang="ts">
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { provideLinkComponent } from '@odh/design-system'
import { AppShell } from '@opendatahub/ui-shell'
import { watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

defineProps<{ config: AppConfig }>()

const { t } = useMessages()
provideLinkComponent(RouterLink)
const route = useRoute()
const appName = () => t('shell.navigation.console')

watchEffect(() => {
  document.title = `${t('shell.brand')} ${appName()}`
})
</script>

<template>
  <AppShell :app-name="appName()" :config="config" :reset-key="route.fullPath">
    <RouterView />
  </AppShell>
</template>
