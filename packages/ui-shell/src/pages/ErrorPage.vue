<script setup lang="ts">
import { ErrorPage as ErrorLayout } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ homeHref?: string }>()
defineEmits<{ retry: [] }>()
const { t } = useMessages()
</script>

<template>
  <ErrorLayout
    :title="t('shell.error.title')"
    :description="t('shell.error.body')"
    :retry-label="t('common.retry')"
    :home-label="t('shell.notFound.home')"
    :home-href="homeHref"
    @retry="$emit('retry')"
  />
</template>
