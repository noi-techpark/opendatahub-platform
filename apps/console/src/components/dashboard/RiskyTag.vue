<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useAppContext } from '../../context.ts'

const { t } = useMessages()
const { config } = useAppContext()

// Said in words and by icon as well as by colour; the tooltip says why.
const why = computed(() =>
  config.storeWidgets?.isolation === 'dom'
    ? t('dashboard.risky.whyDom')
    : t('dashboard.risky.why'),
)
</script>

<template>
  <Tag tone="warning" :title="why" data-risky>
    <TriangleAlert class="mr-1 size-3.5 shrink-0" aria-hidden="true" />
    {{ t('dashboard.risky.label') }}
  </Tag>
</template>
