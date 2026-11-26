import {
  computed,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import type { RunListFilter } from './engine-filters.ts'
import { useFlowRuns } from './use-engine.ts'
import { useShownPage } from './use-paging.ts'
import { pageSizeOf } from '../views/paging.url.ts'

interface PagingUrl {
  state: Ref<{ page: number; pagesize: string }>
  set(
    patch: { page?: number; pagesize?: string },
    options?: { history?: 'push' | 'replace' },
  ): void
}

/** One numbered page of runs, with the page and page size kept in the URL. */
export function useFlowRunPages(
  url: PagingUrl,
  filter: MaybeRefOrGetter<RunListFilter>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const asked = computed(() => url.state.value.page)
  const pageSize = computed(() => pageSizeOf(url.state.value))
  const last = ref<number>()
  const page = useShownPage({
    page: asked,
    last,
    identity: () => [toValue(filter), pageSize.value],
  })
  const runs = useFlowRuns(filter, enabled, { page, pagesize: pageSize })
  const items = computed(() => runs.data.value?.items ?? [])
  const pageCount = computed(() =>
    Math.max(1, runs.data.value?.totalPages ?? 1),
  )
  watch(
    () =>
      runs.data.value && !runs.isPlaceholderData.value
        ? pageCount.value
        : undefined,
    (pages) => {
      last.value = pages
    },
    { immediate: true },
  )
  const total = computed(() => runs.data.value?.total)
  // The answer is for a page beyond the last one; the shown page is on its way.
  const pastTheEnd = computed(() => {
    const data = runs.data.value
    return data !== undefined && data.pagenumber > Math.max(1, data.totalPages)
  })

  return {
    runs,
    items,
    page,
    pageSize,
    pageCount,
    total,
    pastTheEnd,
    firstPage: () => url.set({ page: 1 }),
    setPage: (target: number) => url.set({ page: target }),
    setPageSize: (size: number) => url.set({ pagesize: String(size), page: 1 }),
  }
}
