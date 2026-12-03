<script setup lang="ts">
import { Check, Key, Lock } from '@lucide/vue'
import { SmartLink, Tag, focusRing } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  closed: boolean
  /** The distribution's own request step, when its providers say where to ask. */
  requestHref?: string
  /** The distribution's name, which tells the repeated link apart for a screen reader. */
  title: string
}>()

const { t } = useMessages()
</script>

<template>
  <div v-if="closed" class="flex flex-col items-start gap-1.5">
    <Tag tone="warning" class="gap-1">
      <Lock class="size-3 shrink-0" aria-hidden="true" />{{
        t('discovery.access.closed')
      }}
    </Tag>
    <SmartLink
      v-if="requestHref"
      :href="requestHref"
      :aria-label="t('discovery.dataset.table.requestAccessTo', { title })"
      :class="[
        'text-body-sm inline-flex items-center gap-1 font-bold underline underline-offset-2',
        focusRing,
      ]"
    >
      <Key class="size-3.5 shrink-0" aria-hidden="true" />{{
        t('discovery.access.request')
      }}
    </SmartLink>
  </div>
  <span v-else class="text-success text-body-sm inline-flex items-center gap-1">
    <Check class="size-3.5 shrink-0" aria-hidden="true" />{{
      t('discovery.dataset.table.access.openMark')
    }}
  </span>
</template>
