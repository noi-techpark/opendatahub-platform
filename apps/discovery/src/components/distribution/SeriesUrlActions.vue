<script setup lang="ts">
import { Check, Copy, ExternalLink } from '@lucide/vue'
import { IconButton, focusRing, touchTarget } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{ url: string; name: string }>()

const { t } = useMessages()
const result = ref<'copied' | 'failed'>()
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(props.url)
    result.value = 'copied'
  } catch {
    result.value = 'failed'
  }
  clearTimeout(timer)
  timer = setTimeout(() => {
    result.value = undefined
  }, 2000)
}
onBeforeUnmount(() => clearTimeout(timer))

const announcement = computed(() =>
  result.value ? t(`discovery.distribution.timeseries.${result.value}`) : '',
)
const openLabel = computed(() =>
  t('discovery.distribution.timeseries.open', { name: props.name }),
)
</script>

<template>
  <span class="inline-flex items-center gap-1">
    <IconButton
      :label="t('discovery.distribution.timeseries.copy', { name })"
      @click="copy"
    >
      <Check v-if="result === 'copied'" class="size-4" aria-hidden="true" />
      <Copy v-else class="size-4" aria-hidden="true" />
    </IconButton>
    <a
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="openLabel"
      :title="openLabel"
      :class="[
        'rounded-control text-ink hover:bg-surface-muted inline-flex size-6 items-center justify-center transition-colors',
        focusRing,
        touchTarget,
      ]"
    >
      <ExternalLink class="size-4" aria-hidden="true" />
    </a>
    <span class="sr-only" role="status" aria-live="polite">{{
      announcement
    }}</span>
  </span>
</template>
