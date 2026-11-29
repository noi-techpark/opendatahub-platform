import { parseShape, shapeLimits, toWkt } from 'opendatahub-vue-design/shape'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  activeFilterCount,
  toRequest,
  type FacetKey,
  type SearchSort,
  type SearchState,
} from '@opendatahub/catalog-ui'
import { useLocale } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { searchUrl, type SearchUrlState } from '../views/search.url.ts'

function toSearchState(url: SearchUrlState): SearchState {
  const { category, standard, nature, lifecycle, license } = url
  return {
    q: url.q,
    facets: { category, standard, nature, lifecycle, license },
    closed: url.closed,
    geospatial: url.geospatial,
    from: url.from,
    to: url.to,
    shape: url.shape && toWkt(url.shape, shapeLimits.decimals),
    bbox: url.bbox,
    sort: url.sort,
    page: url.page,
  }
}

/**
 * The search of the page's URL and the ways to change it. A change of the search is a history entry
 * and starts again at the first page; only `setPage` and `correctPage` keep the filters and move it.
 */
export function useSearchState() {
  const url = useUrlState(searchUrl, { router: useRouter() })
  const { current: lang } = useLocale()
  const state = computed(() => toSearchState(url.state.value))
  const request = computed(() => toRequest(state.value, lang.value))
  const activeCount = computed(() => activeFilterCount(state.value))

  function change(patch: Partial<SearchUrlState>) {
    url.set({ ...patch, page: 1 }, { history: 'push' })
  }

  return {
    state,
    request,
    activeCount,
    overflow: url.overflow,
    setQuery: (q: string) => change({ q: q.trim() }),
    setSort: (sort: SearchSort | undefined) => change({ sort }),
    toggle(key: FacetKey, value: string, on?: boolean) {
      const values = url.state.value[key]
      const selected = on ?? !values.includes(value)
      change({
        [key]: selected
          ? [...new Set([...values, value])]
          : values.filter((item) => item !== value),
      })
    },
    setClosed: (closed: boolean | undefined) => change({ closed }),
    setGeospatial: (geospatial: boolean | undefined) => change({ geospatial }),
    setCoverage: (from: string, to: string) => change({ from, to }),
    setShape: (wkt: string | undefined) =>
      change({ shape: wkt ? parseShape(wkt).shape : undefined }),
    setBbox: (bbox: SearchUrlState['bbox']) => change({ bbox }),
    setPage: (page: number) => url.set({ page }, { history: 'push' }),
    /** Corrects a page the URL asks for beyond the last, without a history entry of its own. */
    correctPage(page: number) {
      url.set({ page }, { history: 'replace' })
      url.flush()
    },
    clearFilters() {
      url.reset([
        'category',
        'standard',
        'nature',
        'lifecycle',
        'license',
        'closed',
        'geospatial',
        'from',
        'to',
        'shape',
        'bbox',
        'page',
      ])
    },
  }
}
