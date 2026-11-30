<script setup lang="ts">
import { SmartLink, focusRing } from 'opendatahub-vue-design'
import { featureRows } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{
  title: string
  properties: Record<string, unknown> | undefined
  /** The distribution the feature belongs to, when the map draws several. */
  source?: { title: string; href: string }
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const rows = computed(() => featureRows(props.properties, lang.value))
</script>

<template>
  <div class="flex flex-col gap-2 pr-8">
    <h3 class="text-body-lg font-bold">{{ props.title }}</h3>
    <p v-if="source" class="text-body-sm text-ink-muted">
      {{ source.title }}
    </p>
    <dl
      v-if="rows.length"
      class="text-body-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1"
    >
      <template v-for="row in rows" :key="row.key">
        <dt class="text-ink-muted">{{ row.label }}</dt>
        <dd class="break-words">{{ row.value }}</dd>
      </template>
    </dl>
    <SmartLink
      v-if="source"
      :href="source.href"
      :class="[
        'text-body-sm font-bold underline underline-offset-2',
        focusRing,
      ]"
    >
      {{ t('discovery.map.open') }}
    </SmartLink>
  </div>
</template>
