<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

const { t } = useMessages()
</script>

<template>
  <Tag tone="warning" data-risky>
    <TriangleAlert class="mr-1 size-3.5 shrink-0" aria-hidden="true" />
    {{ t('dashboard.risky.label') }}
  </Tag>
</template>
