<script setup lang="ts">
import { PageHeader } from '@odh/design-system'

defineProps<{
  title: string
  description?: string
  count?: number
  wide?: boolean
}>()
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader :title="title" :description="description" :count="count">
      <template v-if="$slots.actions" #actions>
        <slot name="actions" />
      </template>
    </PageHeader>
    <slot />
  </div>
</template>
