<script setup lang="ts">
import { SmartLink } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useOverview } from '../../composables/use-overview.ts'
import { linkClass, underlinedLinkClass } from '../../ui/classes.ts'

const { t } = useMessages()
const overview = useOverview()

const summary = computed(() => {
  const apis = overview.access.value
  const roleCount = apis.reduce((sum, api) => sum + api.roles.length, 0)
  return {
    count: apis.length,
    kpi:
      apis.length === 0
        ? t('console.overview.access.none')
        : apis.length === 1
          ? t('console.overview.access.apisOne')
          : t('console.overview.access.apis', { count: apis.length }),
    roles:
      roleCount === 1
        ? t('console.overview.access.rolesOne')
        : t('console.overview.access.roles', { count: roleCount }),
  }
})
</script>

<template>
  <div class="flex h-full flex-col justify-between gap-2 p-4">
    <div>
      <p class="text-body-sm text-ink-muted">
        {{ t('console.overview.access.label') }}
      </p>
      <p
        v-if="overview.accessReady.value"
        class="text-body-lg text-ink-muted mt-1.5"
      >
        <strong class="text-kpi text-ink">{{ summary.kpi }}</strong>
        <template v-if="summary.count > 0"> · {{ summary.roles }}</template>
      </p>
      <p v-else class="text-ink-muted mt-1.5" role="status">
        {{ t('common.loading') }}
      </p>
      <SmartLink
        v-if="overview.isNewcomer.value"
        href="/first-access"
        :class="[underlinedLinkClass, 'text-body mt-2 inline-block']"
        >{{ t('console.overview.access.firstAccess') }}</SmartLink
      >
    </div>
    <SmartLink href="/credentials" :class="[linkClass, 'text-body']"
      >{{ t('console.overview.access.view') }} →</SmartLink
    >
  </div>
</template>
