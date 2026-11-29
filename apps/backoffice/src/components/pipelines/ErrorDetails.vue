<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { StepError } from '../../composables/engine-types.ts'
import { errorKindKeys } from './engine.ts'

const props = defineProps<{ error: StepError; title?: string }>()

const { t } = useMessages()
const heading = computed(() => {
  const kind = t(errorKindKeys[props.error.kind])
  return props.title
    ? t('backoffice.pipelines.errors.titled', { title: props.title, kind })
    : kind
})
</script>

<template>
  <Alert tone="danger" :title="heading">
    <p class="break-words">{{ error.message }}</p>
    <p v-if="error.limit" class="text-body-sm mt-1">
      {{ t('backoffice.pipelines.errors.limit') }}:
      <span class="font-mono">{{ error.limit }}</span>
    </p>
    <p v-if="error.exitCode !== undefined" class="text-body-sm mt-1">
      {{ t('backoffice.pipelines.errors.exitCode') }}:
      <span class="font-mono">{{ error.exitCode }}</span>
    </p>
    <details v-if="error.traceback" class="mt-2">
      <summary class="cursor-pointer font-bold">
        {{ t('backoffice.pipelines.errors.traceback') }}
      </summary>
      <pre
        tabindex="0"
        class="bg-surface text-ink text-caption rounded-control mt-2 overflow-x-auto p-3 font-mono"
        >{{ error.traceback }}</pre>
    </details>
  </Alert>
</template>
