<script setup lang="ts">
import { useRoles } from '../../../composables/use-roles.ts'
import DatasetFlows from './DatasetFlows.vue'

const { can } = useRoles()

defineProps<{ datasetId: string }>()
</script>

<template>
  <DatasetFlows v-if="can('pipeline-viewer')" :dataset-id="datasetId" />
</template>
