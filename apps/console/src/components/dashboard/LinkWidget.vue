<script setup lang="ts">
import { LinkBlock } from 'opendatahub-vue-design'
import { linkUrl } from '@opendatahub/widgets/core'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{ options: Options }>()

const { t } = useMessages()

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const label = computed(
  () => text(props.options.label) || t('dashboard.widgets.link.defaultLabel'),
)
const address = computed(() => text(props.options.url))
const href = computed(() => linkUrl(address.value))
const external = computed(() => !href.value?.startsWith('mailto:'))
const note = computed(() => {
  if (!address.value) return t('dashboard.widgets.link.notSet')
  return href.value ? undefined : t('dashboard.widgets.link.invalid')
})
</script>

<template>
  <LinkBlock
    :label="label"
    :href="href ?? undefined"
    :external="external"
    :description="text(options.description) || undefined"
    :note="note"
  />
</template>
