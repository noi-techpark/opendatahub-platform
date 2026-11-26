import type {
  FacetsRequest,
  Language,
  SearchRequest,
  SearchSort,
} from '../types.ts'
import type { BBox } from '../geo.ts'

export const facetKeys = [
  'category',
  'standard',
  'nature',
  'lifecycle',
  'license',
] as const

export type FacetKey = (typeof facetKeys)[number]

export interface SearchState {
  q: string
  facets: Record<FacetKey, string[]>
  /** `false` is open data only, `true` includes datasets with a closed provider. */
  closed?: boolean
  geospatial?: boolean
  /** ISO 8601 dates of the time coverage, as precise as the link gave them (`2020`, `2020-03`, `2020-03-15`); empty is open. */
  from: string
  to: string
  /** The drawn area as WKT, already within the API's limits; the design system's shape module makes it. */
  shape?: string
  bbox?: BBox
  sort?: SearchSort
  /** The page of results, from 1; it is the `pagenumber` of the list request, not of the filters. */
  page: number
}

/** The order the page shows: relevance only means something with a text or a drawn area. */
export function effectiveSort(state: SearchState): SearchSort {
  const ranked = Boolean(state.q || state.shape)
  if (state.sort === 'relevance' && !ranked) return 'title'
  return state.sort ?? (ranked ? 'relevance' : 'title')
}

const coveragePattern = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/

/** Whether `text` is an ISO 8601 calendar date of year, month or day precision. */
export function isCoverageDate(text: string): boolean {
  const found = coveragePattern.exec(text)
  if (!found) return false
  const [, year, month, day] = found
  if (month === undefined) return true
  const m = Number(month)
  if (m < 1 || m > 12) return false
  return (
    day === undefined ||
    (Number(day) >= 1 && Number(day) <= daysIn(Number(year), m))
  )
}

function daysIn(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** The first day a coverage date names: `2020` is 2020-01-01. */
function startOf(date: string) {
  const [year = '', month = '01', day = '01'] = date.split('-')
  return `${year}-${month}-${day}`
}

/** The last day a coverage date names: `2020` is 2020-12-31. */
function endOf(date: string) {
  const [year = '', month = '12', day] = date.split('-')
  const last = String(daysIn(Number(year), Number(month))).padStart(2, '0')
  return `${year}-${month}-${day ?? last}`
}

export function temporalInterval(from: string, to: string) {
  if (!from && !to) return undefined
  return `${from ? startOf(from) : '..'}/${to ? endOf(to) : '..'}`
}

export function toRequest(state: SearchState, lang: Language): SearchRequest {
  const request: SearchRequest = { sort: effectiveSort(state), lang }
  if (state.q) request.q = state.q
  if (state.facets.category.length) {
    request.category = state.facets.category as SearchRequest['category']
  }
  if (state.facets.standard.length) {
    request.standard = state.facets.standard as SearchRequest['standard']
  }
  if (state.facets.nature.length) {
    request.nature = state.facets.nature as SearchRequest['nature']
  }
  if (state.facets.lifecycle.length) {
    request.lifecycle = state.facets.lifecycle as SearchRequest['lifecycle']
  }
  if (state.facets.license.length) request.license = state.facets.license
  if (state.closed !== undefined) request.closed = state.closed
  if (state.geospatial !== undefined) request.geospatial = state.geospatial
  const temporal = temporalInterval(state.from, state.to)
  if (temporal) request.temporal = temporal
  if (state.shape) request.shape = state.shape
  if (state.bbox) request.bbox = state.bbox
  return request
}

/** The filters of a search without what the facet counts ignore: the order and its language. */
export function toFacetsRequest(request: SearchRequest): FacetsRequest {
  const filters = Object.entries(request).filter(
    ([key]) => key !== 'sort' && key !== 'lang',
  )
  return Object.fromEntries(filters)
}

export function activeFilterCount(state: SearchState) {
  const facets = facetKeys.reduce(
    (total, key) => total + state.facets[key].length,
    0,
  )
  return (
    facets +
    (state.closed === undefined ? 0 : 1) +
    (state.geospatial === undefined ? 0 : 1) +
    (state.from || state.to ? 1 : 0) +
    (state.shape ? 1 : 0) +
    (state.bbox ? 1 : 0)
  )
}

export function emptySearch(): SearchState {
  return {
    q: '',
    facets: {
      category: [],
      standard: [],
      nature: [],
      lifecycle: [],
      license: [],
    },
    from: '',
    to: '',
    page: 1,
  }
}
