<script setup lang="ts">
import {
  Button,
  NotFoundPage as NotFoundLayout,
  PageHeader,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  homeHref?: string
  /** The page sits in the padded main region of the account frame, so it brings no container. */
  framed?: boolean
}>()
const { t } = useMessages()
</script>

<template>
  <div v-if="framed" class="flex flex-col gap-6">
    <PageHeader
      :title="t('shell.notFound.title')"
      :description="t('shell.notFound.body')"
    />
    <div>
      <Button variant="primary" :href="homeHref">{{
        t('shell.notFound.home')
      }}</Button>
    </div>
  </div>
  <NotFoundLayout
    v-else
    :title="t('shell.notFound.title')"
    :description="t('shell.notFound.body')"
    :home-label="t('shell.notFound.home')"
    :home-href="homeHref"
  />
</template>
