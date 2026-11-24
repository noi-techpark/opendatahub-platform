<script setup lang="ts">
import { Alert, Button, PageHeader } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { config } from '../session.ts'
import { useRoles } from '../composables/use-roles.ts'

const { t } = useMessages()
const route = useRoute()
const { roles } = useRoles()

const reason = computed(() => {
  if (route.query.reason === 'unavailable') return 'unavailable'
  return typeof route.query.role === 'string' ? 'role' : 'none'
})
const needed = computed(() => String(route.query.role ?? ''))
const held = computed(() => roles.value.join(', '))
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      :title="t(`backoffice.noAccess.${reason}.title`)"
      :description="
        reason === 'role'
          ? t('backoffice.noAccess.role.body', { role: needed, held })
          : t(`backoffice.noAccess.${reason}.body`)
      "
    />
    <Alert v-if="reason === 'none'" tone="info">
      {{ t('backoffice.noAccess.none.how') }}
    </Alert>
    <div class="flex flex-wrap gap-3">
      <Button v-if="reason === 'role'" variant="primary" href="/catalog">
        {{ t('backoffice.noAccess.role.open') }}
      </Button>
      <Button
        :variant="reason === 'role' ? 'secondary' : 'primary'"
        :href="config.appUrls.console"
      >
        {{ t('backoffice.noAccess.console') }}
      </Button>
    </div>
  </div>
</template>
