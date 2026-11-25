<script setup lang="ts">
import { Button } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ hasMore: boolean; loading: boolean; label?: string }>()
defineEmits<{ more: [] }>()

const { t } = useMessages()
</script>

<template>
  <div v-if="hasMore" class="flex justify-center pt-4">
    <Button size="sm" :disabled="loading" @click="$emit('more')">
      {{
        loading ? t('common.loading') : (label ?? t('backoffice.list.showMore'))
      }}
    </Button>
  </div>
</template>
