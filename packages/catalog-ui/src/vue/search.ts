import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import {
  result,
  retryRead,
  searchQuerySerializer,
  toFacetsRequest,
} from '../core/index.ts'
import type { SearchRequest } from '../core/index.ts'
import { useCatalogClient } from './client.ts'

export const pageSize = 20

/**
 * One page of the search and the facet counts of its filters, requested side by side. The counts
 * depend on the filters only, so a change of page or order keeps them.
 */
export function useSearch(request: Ref<SearchRequest>, page: Ref<number>) {
  const client = useCatalogClient()
  const list = useQuery({
    queryKey: computed(() => [
      'collections',
      'search',
      request.value,
      page.value,
    ]),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/collections', {
          params: {
            query: {
              ...request.value,
              pagenumber: page.value,
              pagesize: pageSize,
            },
          },
          querySerializer: searchQuerySerializer,
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    retry: retryRead,
  })
  const facetCounts = useQuery({
    queryKey: computed(() => [
      'collections',
      'facets',
      toFacetsRequest(request.value),
    ]),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/collections/facets', {
          params: { query: toFacetsRequest(request.value) },
          querySerializer: searchQuerySerializer,
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    retry: retryRead,
  })
  return {
    query: list,
    items: computed(() => list.data.value?.items ?? []),
    page: computed(() => list.data.value?.pagenumber ?? page.value),
    total: computed(() => list.data.value?.total ?? 0),
    pageCount: computed(() => list.data.value?.totalPages ?? 0),
    facets: computed(() => facetCounts.data.value),
  }
}
