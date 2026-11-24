import { keepPreviousData, useInfiniteQuery } from '@tanstack/vue-query'
import { computed, ref, watch, type Ref } from 'vue'
import { result, retryRead } from '../core/index.ts'
import type { DatasetPage, SearchRequest } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const pageSize = 20

/**
 * One page of the search at a time. The API pages by cursor, so a page beyond the loaded ones is
 * reached by loading those before it. `requested` is the page the URL asks for: it is reached when
 * the first page has loaded, and again after each change of it; a change of the request makes the
 * loading in progress stop. A page that cannot be loaded leaves the last one that could.
 */
export function useSearch(
  request: Ref<SearchRequest>,
  requested: Ref<number> = ref(1),
) {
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

  async function reach(target: number) {
    const asked = request.value
    while (loaded.value.length < target && query.hasNextPage.value) {
      const before = loaded.value.length
      const outcome = await query.fetchNextPage()
      if (request.value !== asked) return
      if (outcome.isError || loaded.value.length <= before) break
    }
    page.value = Math.min(target, Math.max(loaded.value.length, 1))
  }

  const ready = computed(
    () => query.isSuccess.value && !query.isPlaceholderData.value,
  )
  watch(
    [ready, requested, request],
    () => {
      if (ready.value) void reach(requested.value)
    },
    { immediate: true },
  )

  const total = computed(() => loaded.value[0]?.total ?? 0)
  return {
    query,
    page: computed(() => page.value),
    pageCount: computed(() => Math.ceil(total.value / pageSize)),
    items: computed(() => loaded.value[page.value - 1]?.items ?? []),
    facets: computed(() => loaded.value[0]?.facets),
    total,
  }
}
