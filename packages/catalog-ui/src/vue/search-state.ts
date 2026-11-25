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
import type { SearchSort } from '../core/index.ts'

/** The search of the page's URL, and the ways to change it. A change of filters replaces the history entry; a change of page adds one, so back and forward step through the pages. */
export function useSearchState() {
  const route = useRoute()
  const router = useRouter()
  const { current: lang } = useLocale()
  const state = computed(() => parseSearch(route.query))
  const request = computed(() => toRequest(state.value, lang.value))
  const activeCount = computed(() => activeFilterCount(state.value))

  // Any change of the search starts again at the first page; only `setPage` and `correctPage` keep it.
  function update(
    change: (draft: SearchState) => void,
    paging?: 'push' | 'replace',
  ) {
    const draft = structuredClone(parseSearch(route.query))
    change(draft)
    if (!paging) draft.page = 1
    const location = { query: toQuery(draft) }
    return paging === 'push' ? router.push(location) : router.replace(location)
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
    setShape: (shape: string | undefined) =>
      update((draft) => {
        draft.shape = shape
      }),
    setPage: (page: number) =>
      update((draft) => {
        draft.page = page
      }, 'push'),
    /** Corrects a page the URL asks for beyond the last, without a history entry of its own. */
    correctPage: (page: number) =>
      update((draft) => {
        draft.page = page
      }, 'replace'),
    clearFilters: () =>
      update((draft) => {
        Object.assign(draft, emptySearch(), { q: draft.q, sort: draft.sort })
      }),
    reset: () => router.replace({ query: toQuery(emptySearch()) }),
  }
}
