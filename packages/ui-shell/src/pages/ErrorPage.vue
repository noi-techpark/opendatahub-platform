<script setup lang="ts">
import { Button, PageHeader, container } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

withDefaults(defineProps<{ homeHref?: string }>(), { homeHref: '/' })
defineEmits<{ retry: [] }>()
const { t } = useMessages()
</script>

<template>
  <div :class="[container, 'flex flex-col gap-6 py-10']" role="alert">
    <PageHeader
      :title="t('shell.error.title')"
      :description="t('shell.error.body')"
    />
    <div class="flex flex-wrap gap-3">
      <Button variant="primary" @click="$emit('retry')">
        {{ t('common.retry') }}
      </Button>
      <Button :href="homeHref">{{ t('shell.notFound.home') }}</Button>
    </div>
  </div>
</template>
