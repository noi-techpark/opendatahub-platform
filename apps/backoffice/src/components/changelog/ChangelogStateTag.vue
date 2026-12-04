<script setup lang="ts">
import { StatusIndicator } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { ChangelogState } from '../../api/types.ts'
import { stateKeys, stateTones } from '../../changelog/labels.ts'

defineProps<{ state: ChangelogState; strong?: boolean }>()

const { t } = useMessages()
</script>

<template>
  <StatusIndicator :tone="stateTones[state]" :strong="strong">
    {{ t(stateKeys[state]) }}
  </StatusIndicator>
</template>
