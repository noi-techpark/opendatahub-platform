<script setup lang="ts">
import { Tag } from 'opendatahub-vue-design'
import type { DatasetAccess } from '@opendatahub/catalog-ui'
import { useLabels } from '../composables/use-labels.ts'
import { accessLooks } from './presentation.ts'

defineProps<{
  access: DatasetAccess
  /** Plain "Open" text for open data; without it open data is not drawn. */
  showOpen?: boolean
}>()

const labels = useLabels()
</script>

<template>
  <Tag
    v-if="accessLooks[access]"
    :tone="accessLooks[access]!.tone"
    class="gap-1"
  >
    <component
      :is="accessLooks[access]!.icon"
      class="size-3 shrink-0"
      aria-hidden="true"
    />{{ labels.access(access) }}
  </Tag>
  <span v-else-if="showOpen">{{ labels.access(access) }}</span>
</template>
