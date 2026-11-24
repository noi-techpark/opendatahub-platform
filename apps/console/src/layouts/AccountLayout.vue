<script setup lang="ts">
import { AccountNav, container, type AccountNavGroup } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'

const { t } = useMessages()
const route = useRoute()

const groups = computed<AccountNavGroup[]>(() => [
  {
    id: 'account',
    items: [
      {
        id: 'overview',
        label: t('console.nav.overview'),
        to: '/',
        current: route.path === '/',
      },
      {
        id: 'settings',
        label: t('console.nav.settings'),
        to: '/settings',
        current: route.path === '/settings',
      },
      {
        id: 'tokens',
        label: t('console.nav.tokens'),
        to: '/tokens',
        current: route.path.startsWith('/tokens'),
      },
    ],
  },
])
</script>

<template>
  <div
    :class="[container, 'grid gap-8 py-10 lg:grid-cols-[240px_minmax(0,1fr)]']"
  >
    <AccountNav
      :groups="groups"
      :label="t('console.nav.label')"
      class="self-start"
    />
    <div class="min-w-0">
      <RouterView />
    </div>
  </div>
</template>
