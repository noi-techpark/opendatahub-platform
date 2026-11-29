<script setup lang="ts">
import { Pagination } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  page: number
  pageCount: number
  /** Which of the two paginations of the results this is; they are named apart for assistive technology. */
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
        ? t('discovery.search.pagination.labelTop')
        : t('discovery.search.pagination.label')
    "
    :previous-label="t('discovery.search.pagination.previous')"
    :next-label="t('discovery.search.pagination.next')"
    :page-label="
      (value: number) => t('discovery.search.pagination.page', { page: value })
    "
    @update:page="(value: number) => $emit('update:page', value)"
  >
    <slot />
  </Pagination>
</template>
