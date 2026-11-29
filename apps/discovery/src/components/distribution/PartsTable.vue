<script setup lang="ts">
import { Download } from '@lucide/vue'
import {
  Button,
  DataTable,
  SmartLink,
  focusRing,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import { httpUrl, shortHash, type Part } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{
  parts: Part[]
  hasMore: boolean
  loadingMore: boolean
}>()

defineEmits<{ more: [] }>()

const { t } = useMessages()
const { dateRange, bytes } = useContentLanguage()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'key',
    label: t('discovery.distribution.parts.title'),
    mobile: 'title',
  },
  {
    key: 'period',
    label: t('discovery.distribution.parts.period'),
    mobile: 'meta',
  },
  {
    key: 'size',
    label: t('discovery.distribution.parts.size'),
    mobile: 'meta',
  },
  {
    key: 'checksum',
    label: t('discovery.distribution.parts.checksum'),
    mobile: 'hidden',
  },
])

const rows = computed(() =>
  props.parts.map((part) => ({
    key: part.key,
    period: dateRange(part.period),
    size: bytes(part.size),
    checksum: shortHash(part.sha256),
    sha256: part.sha256,
    url: httpUrl(part.downloadURL),
  })),
)
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :caption="t('discovery.distribution.parts.label')"
      row-key="key"
      :columns="columns"
      :rows="rows"
      actions-class="w-40"
    >
      <template #cell-key="{ value }">
        <span class="text-body-sm break-all font-mono">{{ value }}</span>
      </template>
      <template #cell-checksum="{ row }">
        <span class="text-body-sm font-mono" :title="row.sha256">
          {{ row.checksum }}
        </span>
      </template>
      <template #actions="{ row }">
        <SmartLink
          v-if="row.url"
          :href="row.url"
          :aria-label="
            t('discovery.distribution.parts.downloadFile', { key: row.key })
          "
          :class="[
            'text-body-sm inline-flex items-center gap-1 font-bold underline underline-offset-2',
            focusRing,
          ]"
        >
          <Download class="size-4" aria-hidden="true" />
          {{ t('discovery.distribution.parts.download') }}
        </SmartLink>
      </template>
    </DataTable>
    <div v-if="hasMore">
      <Button :loading="loadingMore" @click="$emit('more')">
        {{ t('discovery.distribution.parts.more') }}
      </Button>
    </div>
  </div>
</template>
