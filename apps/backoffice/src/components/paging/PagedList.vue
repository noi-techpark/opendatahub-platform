<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, ref, watch } from 'vue'
import { pageRange } from '../../api/paging.ts'
import PagerBar from './PagerBar.vue'

const props = defineProps<{
  name: string
  page: number
  pageCount: number
  // Items in the whole list; without it the list has no known end and the summary is "Page n".
  total?: number
  pageSize?: number
  sizeChoices?: readonly number[]
  busy?: boolean
}>()
const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [size: number]
}>()

const { t } = useMessages()

const root = ref<HTMLElement>()
const moved = ref(false)
watch(
  () => [props.page, props.pageSize],
  () => {
    moved.value = true
  },
)

const range = computed(() =>
  props.total === undefined || props.pageSize === undefined
    ? undefined
    : pageRange(props.page, props.pageSize, props.total),
)
const summary = computed(() => {
  if (props.total === undefined)
    return t('backoffice.list.pager.page', { page: props.page })
  return range.value
    ? t('backoffice.list.pager.range', { ...range.value, total: props.total })
    : ''
})
// Said only once the person has moved, so a list that merely loads is silent.
const announcement = computed(() => {
  if (!moved.value) return ''
  if (props.total === undefined) return summary.value
  return range.value
    ? t('backoffice.list.pager.announce', {
        ...range.value,
        total: props.total,
      })
    : ''
})

// A change from the bar under the list leaves the reader at the bottom of the new rows, so the
// top of the list, with its own pager, is brought back; focus stays on the pager. `nearest`
// would do nothing for a list taller than the window.
async function scrollToTop() {
  await nextTick()
  const top = root.value?.getBoundingClientRect().top ?? 0
  if (top < 0) root.value?.scrollIntoView?.({ block: 'start' })
}

function changePage(page: number, from: 'top' | 'bottom') {
  emit('update:page', page)
  if (from === 'bottom') void scrollToTop()
}

function changeSize(size: number, from: 'top' | 'bottom') {
  emit('update:pageSize', size)
  if (from === 'bottom') void scrollToTop()
}
</script>

<template>
  <div ref="root" class="flex min-w-0 flex-col gap-4">
    <PagerBar
      :page="page"
      :page-size="pageSize"
      :name="name"
      position="top"
      :page-count="pageCount"
      :summary="summary"
      :size-choices="sizeChoices"
      @update:page="changePage($event, 'top')"
      @update:page-size="changeSize($event, 'top')"
    />
    <div :aria-busy="busy ? 'true' : undefined">
      <slot />
    </div>
    <PagerBar
      :page="page"
      :page-size="pageSize"
      :name="name"
      position="bottom"
      :page-count="pageCount"
      :summary="summary"
      :size-choices="sizeChoices"
      @update:page="changePage($event, 'bottom')"
      @update:page-size="changeSize($event, 'bottom')"
    />
    <p class="sr-only" role="status">{{ announcement }}</p>
  </div>
</template>
