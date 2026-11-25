import {
  categoryValues,
  datasetLifecycleValues,
  natureValues,
  searchSortValues,
  standardNameValues,
} from '@opendatahub/api'
import type {
  FacetsRequest,
  Language,
  SearchRequest,
  SearchSort,
} from '../types.ts'
import { parseShape } from './shape.ts'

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
  /** Four-digit years of the time coverage. */
  from: string
  to: string
  /** The drawn area as WKT, already within the API's limits; the design system's shape module makes it. */
  shape?: string
  sort?: SearchSort
  /** The page of results, from 1; it is the `pagenumber` of the list request, not of the filters. */
  page: number
}

/** The shape of a vue-router `LocationQuery`, without depending on the router. */
export type QueryInput = Record<
  string,
  string | null | undefined | (string | null)[]
>

export type QueryOutput = Record<string, string | string[]>

const allowed: Record<FacetKey, readonly string[] | undefined> = {
  category: categoryValues,
  standard: standardNameValues,
  nature: natureValues,
  lifecycle: datasetLifecycleValues,
  license: undefined,
}

const yearPattern = /^\d{4}$/
const pagePattern = /^[1-9]\d{0,3}$/

function list(value: QueryInput[string]): string[] {
  if (value === undefined || value === null) return []
  const values = Array.isArray(value) ? value : [value]
  return values.filter((item): item is string => Boolean(item))
}

function single(value: QueryInput[string]) {
  return list(value)[0] ?? ''
}

function flag(value: string): boolean | undefined {
  if (value === 'true') return true
  if (value === 'false') return false
  return undefined
}

function facetValues(key: FacetKey, query: QueryInput) {
  const values = [...new Set(list(query[key]))]
  const known = allowed[key]
  return known ? values.filter((value) => known.includes(value)) : values
}

export function parseSearch(query: QueryInput): SearchState {
  const facets = Object.fromEntries(
    facetKeys.map((key) => [key, facetValues(key, query)]),
  ) as Record<FacetKey, string[]>
  const from = single(query.from)
  const to = single(query.to)
  const sort = single(query.sort) as SearchSort
  const page = single(query.page)
  return {
    q: single(query.q).trim(),
    facets,
    closed: flag(single(query.closed)),
    geospatial: flag(single(query.geospatial)),
    from: yearPattern.test(from) ? from : '',
    to: yearPattern.test(to) ? to : '',
    shape: parseShape(single(query.shape)),
    sort: searchSortValues.includes(sort) ? sort : undefined,
    page: pagePattern.test(page) ? Number(page) : 1,
  }
}

export function toQuery(state: SearchState): QueryOutput {
  const query: QueryOutput = {}
  if (state.q) query.q = state.q
  for (const key of facetKeys) {
    if (state.facets[key].length) query[key] = [...state.facets[key]]
  }
  if (state.closed !== undefined) query.closed = String(state.closed)
  if (state.geospatial !== undefined) {
    query.geospatial = String(state.geospatial)
  }
  if (state.from) query.from = state.from
  if (state.to) query.to = state.to
  if (state.shape) query.shape = state.shape
  if (state.sort) query.sort = state.sort
  if (state.page > 1) query.page = String(state.page)
  return query
}

/** The order the page shows: relevance only means something with a text or a drawn area. */
export function effectiveSort(state: SearchState): SearchSort {
  const ranked = Boolean(state.q || state.shape)
  if (state.sort === 'relevance' && !ranked) return 'title'
  return state.sort ?? (ranked ? 'relevance' : 'title')
}

export function temporalInterval(from: string, to: string) {
  if (!from && !to) return undefined
  return `${from ? `${from}-01-01` : '..'}/${to ? `${to}-12-31` : '..'}`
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
    (state.shape ? 1 : 0)
  )
}

export function emptySearch(): SearchState {
  return parseSearch({})
}
