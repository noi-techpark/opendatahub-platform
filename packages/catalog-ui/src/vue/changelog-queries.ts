import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import {
  readChangelog,
  type ChangelogFilters,
} from '../core/changelog/index.ts'
import { result, retryRead } from '../core/errors.ts'
import { useCatalogClient } from './client.ts'

/** One page of published entries for the filters, with the kind and severity counts. */
export function useChangelog(
  filters: MaybeRefOrGetter<ChangelogFilters>,
  page: MaybeRefOrGetter<number>,
  size: MaybeRefOrGetter<number>,
) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() => [
      'changelog',
      toValue(filters),
      toValue(page),
      toValue(size),
    ]),
    queryFn: ({ signal }) =>
      readChangelog(
        client,
        toValue(filters),
        { number: toValue(page), size: toValue(size) },
        signal,
      ),
    placeholderData: keepPreviousData,
    retry: retryRead,
  })
}

/** One published entry; a draft, a scheduled and an unknown entry are all a 404. */
export function useChangelogEntry(id: MaybeRefOrGetter<string>) {
  const client = useCatalogClient()
  return useQuery({
    queryKey: computed(() => ['changelog', 'entry', toValue(id)]),
    queryFn: async ({ signal }) =>
      result(
        await client.GET('/v1/changelog/{id}', {
          params: { path: { id: toValue(id) } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}
