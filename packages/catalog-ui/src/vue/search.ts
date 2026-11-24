import { keepPreviousData, useInfiniteQuery } from '@tanstack/vue-query'
import { computed, ref, watch, type Ref } from 'vue'
import { result, retryRead } from '../core/index.ts'
import type { DatasetPage, SearchRequest } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const pageSize = 20

/**
 * One page of the search at a time. The API pages by cursor, so a page beyond the loaded ones is
 * reached by loading those before it; a change of the request starts again at the first.
 */
export function useSearch(request: Ref<SearchRequest>) {
  const client = useCatalogClient()
  const query = useInfiniteQuery({
    queryKey: computed(() => ['datasets', 'search', request.value]),
    queryFn: async ({ pageParam, signal }) => {
      const paging = {
        limit: pageSize,
        ...(pageParam ? { cursor: pageParam } : {}),
      }
      // A drawn shape does not fit a query string, so shape searches use the POST form.
      if (request.value.shape) {
        return result(
          await client.POST('/v1/datasets/search', {
            body: { ...request.value, ...paging },
            signal,
          }),
        )
      }
      return result(
        await client.GET('/v1/datasets', {
          params: { query: { ...request.value, ...paging } },
          signal,
        }),
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page: DatasetPage) => page.nextCursor,
    placeholderData: keepPreviousData,
    retry: retryRead,
  })
  const loaded = computed(() => query.data.value?.pages ?? [])
  const page = ref(1)
  watch(request, () => {
    page.value = 1
  })

  async function goTo(target: number) {
    while (loaded.value.length < target && query.hasNextPage.value) {
      await query.fetchNextPage()
    }
    page.value = Math.min(target, Math.max(loaded.value.length, 1))
  }

  const total = computed(() => loaded.value[0]?.total ?? 0)
  return {
    query,
    page: computed(() => page.value),
    goTo,
    pageCount: computed(() => Math.ceil(total.value / pageSize)),
    items: computed(() => loaded.value[page.value - 1]?.items ?? []),
    facets: computed(() => loaded.value[0]?.facets),
    total,
  }
}
