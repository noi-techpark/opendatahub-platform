<script setup lang="ts">
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { AppShell } from '@opendatahub/ui-shell'
import { watchEffect } from 'vue'
import { RouterView, useRoute } from 'vue-router'

defineProps<{ config: AppConfig }>()

const { t } = useMessages()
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
