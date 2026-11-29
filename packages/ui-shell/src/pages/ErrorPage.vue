<script setup lang="ts">
import {
  Button,
  ErrorPage as ErrorLayout,
  PageHeader,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  homeHref?: string
  /** See `NotFoundPage`. */
  framed?: boolean
}>()
defineEmits<{ retry: [] }>()
const { t } = useMessages()
</script>

<template>
  <div v-if="framed" class="flex flex-col gap-6" role="alert">
    <PageHeader
      :title="t('shell.error.title')"
      :description="t('shell.error.body')"
    />
    <div class="flex flex-wrap gap-3">
      <Button variant="primary" @click="$emit('retry')">{{
        t('common.retry')
      }}</Button>
      <Button :href="homeHref">{{ t('shell.notFound.home') }}</Button>
    </div>
  </div>
  <ErrorLayout
    v-else
    :title="t('shell.error.title')"
    :description="t('shell.error.body')"
    :retry-label="t('common.retry')"
    :home-label="t('shell.notFound.home')"
    :home-href="homeHref"
    @retry="$emit('retry')"
  />
</template>
