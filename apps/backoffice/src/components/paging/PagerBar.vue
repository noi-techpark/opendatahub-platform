<script setup lang="ts">
import { Pagination, Select } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{
  name: string
  position: 'top' | 'bottom'
  page: number
  pageCount: number
  summary: string
  pageSize?: number
  sizeChoices?: readonly number[]
}>()
const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [size: number]
}>()

const { t } = useMessages()

const label = computed(() =>
  t(
    props.position === 'top'
      ? 'backoffice.list.pager.navTop'
      : 'backoffice.list.pager.navBottom',
    { list: props.name },
  ),
)
const sizeOptions = computed(() =>
  (props.sizeChoices ?? []).map((size) => ({
    value: String(size),
    label: String(size),
  })),
)
</script>

<template>
  <div class="flex flex-wrap items-center justify-end gap-x-6 gap-y-2">
    <Select
      v-if="sizeChoices?.length"
      :model-value="String(pageSize)"
      :label="t('backoffice.list.pager.pageSize')"
      :prefix="`${t('backoffice.list.pager.pageSize')}:`"
      :options="sizeOptions"
      @update:model-value="(value) => emit('update:pageSize', Number(value))"
    />
    <Pagination
      :page="page"
      :page-count="Math.max(1, pageCount)"
      :label="label"
      :previous-label="t('backoffice.list.pager.previous')"
      :next-label="t('backoffice.list.pager.next')"
      :page-label="
        (number) => t('backoffice.list.pager.page', { page: number })
      "
      @update:page="emit('update:page', $event)"
    >
      {{ summary }}
    </Pagination>
  </div>
</template>
