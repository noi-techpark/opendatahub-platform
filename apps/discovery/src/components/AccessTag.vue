<script setup lang="ts">
import { Tag } from 'opendatahub-vue-design'
import type { CollectionAccess } from '@opendatahub/catalog-ui'
import { useLabels } from '../composables/use-labels.ts'
import { accessLooks } from './presentation.ts'

defineProps<{
  access: CollectionAccess
  /** Plain "Open" text for open data; without it open data is not drawn. */
  showOpen?: boolean
}>()

const labels = useLabels()
</script>

<template>
  <Tag v-if="accessLooks[access]" :tone="accessLooks[access]!.tone">
    <component :is="accessLooks[access]!.icon" aria-hidden="true" />{{
      labels.access(access)
    }}
  </Tag>
  <span v-else-if="showOpen">{{ labels.access(access) }}</span>
</template>
