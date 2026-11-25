import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLocale } from '@opendatahub/i18n/vue'
import {
  activeFilterCount,
  emptySearch,
  parseSearch,
  toQuery,
  toRequest,
  type FacetKey,
  type SearchState,
} from '../core/index.ts'
import type { Area, SearchSort } from '../core/index.ts'

/** The search of the page's URL, and the ways to change it. A change replaces the history entry. */
export function useSearchState() {
  const route = useRoute()
  const router = useRouter()
  const { current: lang } = useLocale()
  const state = computed(() => parseSearch(route.query))
  const request = computed(() => toRequest(state.value, lang.value))
  const activeCount = computed(() => activeFilterCount(state.value))

  // Any change of the search starts again at the first page; only `setPage` keeps it.
  function update(change: (draft: SearchState) => void, keepPage = false) {
    const draft = structuredClone(parseSearch(route.query))
    change(draft)
    if (!keepPage) draft.page = 1
    return router.replace({ query: toQuery(draft) })
  }

  return {
    state,
    request,
    activeCount,
    setQuery: (q: string) =>
      update((draft) => {
        draft.q = q.trim()
      }),
    setSort: (sort: SearchSort | undefined) =>
      update((draft) => {
        draft.sort = sort
      }),
    toggle: (key: FacetKey, value: string, on?: boolean) =>
      update((draft) => {
        const values = draft.facets[key]
        const selected = on ?? !values.includes(value)
        draft.facets[key] = selected
          ? [...new Set([...values, value])]
          : values.filter((item) => item !== value)
      }),
    setClosed: (closed: boolean | undefined) =>
      update((draft) => {
        draft.closed = closed
      }),
    setGeospatial: (geospatial: boolean | undefined) =>
      update((draft) => {
        draft.geospatial = geospatial
      }),
    setCoverage: (from: string, to: string) =>
      update((draft) => {
        draft.from = from
        draft.to = to
      }),
    setShape: (shape: Area | undefined) =>
      update((draft) => {
        draft.shape = shape
      }),
    setPage: (page: number) =>
      update((draft) => {
        draft.page = page
      }, true),
    clearFilters: () =>
      update((draft) => {
        Object.assign(draft, emptySearch(), { q: draft.q, sort: draft.sort })
      }),
    reset: () => router.replace({ query: toQuery(emptySearch()) }),
  }
}
