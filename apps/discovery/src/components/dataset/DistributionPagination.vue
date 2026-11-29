<script setup lang="ts">
import { Pagination } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  page: number
  pageCount: number
  /** The two paginations of the table are named apart for assistive technology. */
  position: 'top' | 'bottom'
}>()

defineEmits<{ 'update:page': [page: number] }>()

const { t } = useMessages()
</script>

<template>
  <Pagination
    :page="page"
    :page-count="pageCount"
    :label="
      position === 'top'
        ? t('discovery.dataset.table.pagination.labelTop')
        : t('discovery.dataset.table.pagination.labelBottom')
    "
    :previous-label="t('discovery.dataset.table.pagination.previous')"
    :next-label="t('discovery.dataset.table.pagination.next')"
    :page-label="
      (value: number) =>
        t('discovery.dataset.table.pagination.page', { page: value })
    "
    @update:page="(value: number) => $emit('update:page', value)"
  >
    <slot />
  </Pagination>
</template>
