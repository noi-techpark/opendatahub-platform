<script setup lang="ts">
import { NotFoundPage as NotFoundLayout } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ homeHref?: string }>()
const { t } = useMessages()
</script>

<template>
  <NotFoundLayout
    :title="t('shell.notFound.title')"
    :description="t('shell.notFound.body')"
    :home-label="t('shell.notFound.home')"
    :home-href="homeHref"
  />
</template>
