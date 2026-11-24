<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import type { TokenAccessLine } from '../tokens/grants.ts'
import RoleTags from './RoleTags.vue'

defineProps<{ lines: TokenAccessLine[] }>()

const { t } = useMessages()
</script>

<template>
  <p v-if="lines.length === 0" class="text-ink-muted">
    {{ t('console.tokens.access.none') }}
  </p>
  <ul v-else class="flex flex-col gap-2">
    <li v-for="line in lines" :key="line.clientId" class="flex flex-col gap-1">
      <span class="font-bold">
        {{ line.label }}
        <span v-if="line.followsAll" class="text-ink-muted font-normal">
          · {{ t('console.tokens.access.allRoles') }}
        </span>
      </span>
      <RoleTags :roles="line.roles" />
    </li>
  </ul>
</template>
