<script setup lang="ts">
import { Button, PageHeader, container } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

withDefaults(defineProps<{ homeHref?: string }>(), { homeHref: '/' })
const { t } = useMessages()
</script>

<template>
  <div :class="[container, 'flex flex-col gap-6 py-10']">
    <PageHeader
      :title="t('shell.notFound.title')"
      :description="t('shell.notFound.body')"
    />
    <div>
      <Button variant="primary" :href="homeHref">
        {{ t('shell.notFound.home') }}
      </Button>
    </div>
  </div>
</template>
