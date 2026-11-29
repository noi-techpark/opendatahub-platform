<script setup lang="ts">
import { Alert, Button, PageHeader } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { config } from '../session.ts'
import { useRoles } from '../composables/use-roles.ts'
import type { Denial } from '../router/denial.ts'

const props = defineProps<{ denial: Denial }>()

const { t } = useMessages()
const { roles } = useRoles()

const reason = computed(() => props.denial.reason)
const needed = computed(() =>
  props.denial.reason === 'role' ? props.denial.role : '',
)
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
