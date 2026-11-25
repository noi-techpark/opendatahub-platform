<script setup lang="ts">
import { useRoles } from '../../../composables/use-roles.ts'
import DistributionFlows from './DistributionFlows.vue'

const { can } = useRoles()

defineProps<{ distributionId: string }>()
</script>

<template>
  <DistributionFlows
    v-if="can('pipeline-viewer')"
    :distribution-id="distributionId"
  />
</template>
