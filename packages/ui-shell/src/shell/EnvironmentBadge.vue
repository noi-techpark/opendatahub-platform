<script setup lang="ts">
import { Tag } from '@odh/design-system'
import type { Badge } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{ badge: Badge }>()
const { t } = useMessages()
const text = computed(() =>
  props.badge === 'LOCAL'
    ? t('shell.environment.local')
    : t('shell.environment.test'),
)
</script>

<template>
  <Tag tone="warning" data-testid="environment-badge">{{ text }}</Tag>
</template>
