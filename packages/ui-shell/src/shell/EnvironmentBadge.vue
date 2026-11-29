<script setup lang="ts">
import { EnvironmentTag } from 'opendatahub-vue-design'
import type { Badge } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{ badge: Badge }>()
const { t } = useMessages()
// Environment names are not translated, as in the databrowser.
const name = computed(() => (props.badge === 'LOCAL' ? 'LOCAL' : 'TESTING'))
</script>

<template>
  <EnvironmentTag
    :label="t('shell.environment.label')"
    data-testid="environment-badge"
    >{{ name }}</EnvironmentTag
  >
</template>
