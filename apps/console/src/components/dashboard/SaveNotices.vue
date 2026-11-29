<script setup lang="ts">
import { Alert, Button, SaveFailedNotice } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { SaveFailure } from '../../composables/use-dashboard.ts'

defineProps<{ failure: SaveFailure; over?: number }>()

const emit = defineEmits<{
  reload: []
  keepMine: []
  retry: []
}>()

const { t } = useMessages()
</script>

<template>
  <Alert
    v-if="failure === 'conflict'"
    tone="warning"
    :title="t('dashboard.failure.conflictTitle')"
  >
    <p>{{ t('dashboard.failure.conflictBody') }}</p>
    <div class="mt-3 flex flex-wrap gap-2">
      <Button size="sm" @click="emit('reload')">{{
        t('dashboard.failure.reload')
      }}</Button>
      <Button size="sm" variant="ghost" @click="emit('keepMine')">{{
        t('dashboard.failure.keepMine')
      }}</Button>
    </div>
  </Alert>
  <Alert v-else-if="failure === 'too-many'" tone="danger">
    {{ t('dashboard.failure.tooMany', { count: over ?? 0 }) }}
  </Alert>
  <Alert v-else-if="failure === 'too-large'" tone="danger">
    {{ t('dashboard.failure.tooLarge') }}
  </Alert>
  <SaveFailedNotice
    v-else-if="failure === 'error'"
    :message="t('dashboard.failure.saveFailed')"
    :retry-label="t('dashboard.page.retry')"
    @retry="emit('retry')"
  />
</template>
