<script setup lang="ts">
import { Pagination } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
  page: number
  pageCount: number
}>()

defineEmits<{ 'update:page': [page: number] }>()

const { t } = useMessages()
</script>

<template>
  <Pagination
    :page="page"
    :page-count="pageCount"
    :label="t('discovery.collection.table.pagination.label')"
    :previous-label="t('discovery.collection.table.pagination.previous')"
    :next-label="t('discovery.collection.table.pagination.next')"
    :page-label="
      (value: number) =>
        t('discovery.collection.table.pagination.page', { page: value })
    "
    @update:page="(value: number) => $emit('update:page', value)"
  >
    <slot />
  </Pagination>
</template>
