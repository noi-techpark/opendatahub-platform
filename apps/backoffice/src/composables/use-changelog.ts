import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { catalog } from '../api/client.ts'
import { result, retryRead, succeeded } from '../api/result.ts'
import type { ChangelogEntryInput, ChangelogState } from '../api/types.ts'
import { keepWithinList } from './use-paging.ts'

export const changelogKeys = {
  list: (
    state: ChangelogState | undefined,
    q: string,
    page: number,
    pagesize: number,
  ) => ['admin', 'changelog', state ?? 'all', { q, page, pagesize }] as const,
  entry: (id: string) => ['admin', 'changelog', 'entry', id] as const,
}

/** One page of every entry, drafts first, with its state and provenance; `q` searches the titles. */
export function useAdminChangelog(
  state: MaybeRefOrGetter<ChangelogState | undefined>,
  q: MaybeRefOrGetter<string>,
  page: MaybeRefOrGetter<number>,
  pagesize: MaybeRefOrGetter<number>,
) {
  const key = computed(() =>
    changelogKeys.list(
      toValue(state),
      toValue(q),
      toValue(page),
      toValue(pagesize),
    ),
  )
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const chosen = toValue(state)
      const text = toValue(q).trim()
      return result(
        await catalog.GET('/v1/admin/changelog', {
          params: {
            query: {
              ...(chosen ? { state: [chosen] } : {}),
              ...(text ? { q: text } : {}),
              pagenumber: toValue(page),
              pagesize: toValue(pagesize),
            },
          },
          signal,
        }),
      )
    },
    placeholderData: keepWithinList(() => key.value),
    retry: retryRead,
  })
}

export function useChangelogEntryAdmin(id: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => changelogKeys.entry(id.value)),
    queryFn: async ({ signal }) =>
      result(
        await catalog.GET('/v1/admin/changelog/{id}', {
          params: { path: { id: id.value } },
          signal,
        }),
      ),
    enabled,
    retry: retryRead,
  })
}

/** The stored entry comes back with the state the catalog derived, which the editor then shows. */
export function useSaveChangelogEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string
      body: ChangelogEntryInput
    }) =>
      result(
        await catalog.PUT('/v1/changelog/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: (entry) => {
      client.setQueryData(changelogKeys.entry(entry.id), entry)
      return client.invalidateQueries({
        queryKey: ['admin', 'changelog'],
        predicate: (query) => query.queryKey[2] !== 'entry',
      })
    },
  })
}

export function useDeleteChangelogEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      succeeded(
        await catalog.DELETE('/v1/changelog/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: (_result, id) => {
      client.removeQueries({ queryKey: changelogKeys.entry(id) })
      return client.invalidateQueries({ queryKey: ['admin', 'changelog'] })
    },
  })
}
