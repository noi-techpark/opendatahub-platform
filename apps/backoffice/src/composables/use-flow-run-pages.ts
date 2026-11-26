import { useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import type { RunListFilter } from './engine-filters.ts'
import { readRunPage, useFlowRuns } from './use-engine.ts'
import { useCursorPages } from './use-paging.ts'

interface CursorUrl {
  state: Ref<{ page: number; pagesize: string; cursor: string }>
  set(
    patch: { page?: number; pagesize?: string; cursor?: string },
    options?: { history?: 'push' | 'replace' },
  ): void
}

/** One page of runs, numbered, with the page, page size and cursor kept in the URL. */
export function useFlowRunPages(
  url: CursorUrl,
  filter: MaybeRefOrGetter<RunListFilter>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const client = useQueryClient()
  const page = computed(() => url.state.value.page)
  const cursor = computed(() => url.state.value.cursor)
  const limit = computed(() => Number(url.state.value.pagesize))

  // A page without its cursor, or a cursor on page 1, is a link that lost one of the two.
  const consistent = computed(() =>
    page.value === 1 ? cursor.value === '' : cursor.value !== '',
  )
  watch(
    consistent,
    (ok) => {
      if (!ok) url.set({ page: 1, cursor: '' }, { history: 'replace' })
    },
    { immediate: true },
  )

  const runs = useFlowRuns(filter, () => toValue(enabled) && consistent.value, {
    cursor,
    limit,
  })
  const pages = useCursorPages({
    page,
    cursor,
    next: () =>
      runs.isPlaceholderData.value ? undefined : runs.data.value?.nextCursor,
    identity: () => [toValue(filter), limit.value],
    readNext: async (from) =>
      (
        await readRunPage(client, toValue(filter), {
          cursor: from,
          limit: limit.value,
        })
      ).nextCursor,
    go: (target, to) => url.set({ page: target, cursor: to }),
  })
  const items = computed(() => runs.data.value?.items ?? [])

  function firstPage() {
    url.set({ page: 1, cursor: '' })
  }

  function setPageSize(size: number) {
    url.set({ pagesize: String(size), page: 1, cursor: '' })
  }

  return {
    runs,
    items,
    page,
    cursor,
    limit,
    firstPage,
    setPageSize,
    ...pages,
  }
}
