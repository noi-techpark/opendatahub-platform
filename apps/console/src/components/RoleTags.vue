<script setup lang="ts">
import { Tag } from '@odh/design-system'

defineProps<{
  roles: string[]
  /** Roles that ride on every token, drawn quieter; `title` says why. */
  inherited?: string[]
  inheritedTitle?: string
}>()
</script>

<template>
  <ul class="flex flex-wrap gap-1.5">
    <li v-for="role in roles" :key="role">
      <Tag
        :tone="inherited?.includes(role) ? 'muted' : 'outline'"
        :title="inherited?.includes(role) ? inheritedTitle : undefined"
        class="normal-case"
      >
        {{ role }}
      </Tag>
    </li>
  </ul>
</template>
