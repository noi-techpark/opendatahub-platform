<script setup lang="ts">
import { SmartLink, Tag } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useWidgetEnvironment } from '../../../composables/use-widget-environment.ts'
import { useAppContext } from '../../../context.ts'
import { exampleNewDatasets } from '../../../dashboard/example-data.ts'
import type {
  ExampleCategory,
  ExampleNewDatasetId,
} from '../../../dashboard/example-data.ts'
import { formatDay } from '../../../format/intl.ts'
import { linkClass } from '../../../ui/classes.ts'

const { t } = useMessages()
const { config } = useAppContext()
const { lang } = useWidgetEnvironment()

const titleKeys = {
  neogy: 'dashboard.sample.newDatasets.items.neogy',
  snow: 'dashboard.sample.newDatasets.items.snow',
  bikeMerano: 'dashboard.sample.newDatasets.items.bikeMerano',
  hiking: 'dashboard.sample.newDatasets.items.hiking',
} as const satisfies Record<ExampleNewDatasetId, MessageKey>

const categoryKeys = {
  mobility: 'dashboard.sample.newDatasets.categories.mobility',
  tourism: 'dashboard.sample.newDatasets.categories.tourism',
} as const satisfies Record<ExampleCategory, MessageKey>

const items = computed(() =>
  exampleNewDatasets.map(({ id, category, addedOn }) => ({
    id,
    title: t(titleKeys[id]),
    category: t(categoryKeys[category]),
    date: formatDay(lang.value, addedOn),
  })),
)
</script>

<template>
  <div class="flex h-full flex-col p-4 pt-2">
    <ul class="divide-line divide-y">
      <li
        v-for="item in items"
        :key="item.id"
        class="text-body grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-x-3 py-2"
      >
        <Tag tone="outline" class="justify-self-start">{{ item.category }}</Tag>
        <span class="font-bold">{{ item.title }}</span>
        <span class="text-body-sm text-ink-subtle whitespace-nowrap">{{
          item.date
        }}</span>
      </li>
    </ul>
    <SmartLink
      :href="config.appUrls.discovery"
      :class="[linkClass, 'text-body mt-auto self-start pt-3']"
      >{{ t('dashboard.sample.newDatasets.browse') }} →</SmartLink
    >
  </div>
</template>
