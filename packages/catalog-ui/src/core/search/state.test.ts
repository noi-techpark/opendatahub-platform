import { describe, expect, it } from 'vitest'
import {
  activeFilterCount,
  effectiveSort,
  emptySearch,
  isCoverageDate,
  temporalInterval,
  toFacetsRequest,
  toRequest,
  type SearchState,
} from './state.ts'

const square = 'POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))'

function search(change: Partial<SearchState> = {}): SearchState {
  return { ...emptySearch(), ...change }
}

describe('emptySearch', () => {
  it('asks for nothing and starts at the first page', () => {
    expect(emptySearch()).toEqual({
      q: '',
      facets: {
        category: [],
        standard: [],
        nature: [],
        lifecycle: [],
        license: [],
        access: [],
      },
      from: '',
      to: '',
      page: 1,
    })
  })
})

describe('effectiveSort', () => {
  it('is relevance with a text or a shape, the title otherwise', () => {
    expect(effectiveSort(search({ q: 'a' }))).toBe('relevance')
    expect(effectiveSort(emptySearch())).toBe('title')
    expect(effectiveSort(search({ shape: square }))).toBe('relevance')
  })

  it('keeps a chosen order, and replaces relevance when there is nothing to rank', () => {
    expect(effectiveSort(search({ q: 'a', sort: 'modified' }))).toBe('modified')
    expect(effectiveSort(search({ sort: 'relevance' }))).toBe('title')
  })
})

describe('toRequest', () => {
  it('names the language and the order, and carries every filter', () => {
    const request = toRequest(
      search({
        q: 'parking',
        facets: {
          category: ['mobility'],
          standard: ['gtfs'],
          nature: ['archive'],
          lifecycle: ['beta'],
          license: ['CC0-1.0'],
          access: ['partly', 'closed'],
        },
        geospatial: true,
        from: '2019',
        to: '2021',
        bbox: [11, 46, 12, 47],
      }),
      'de',
    )
    expect(request).toEqual({
      q: 'parking',
      sort: 'relevance',
      lang: 'de',
      category: ['mobility'],
      standard: ['gtfs'],
      nature: ['archive'],
      lifecycle: ['beta'],
      license: ['CC0-1.0'],
      access: ['partly', 'closed'],
      geospatial: true,
      temporal: '2019-01-01/2021-12-31',
      bbox: [11, 46, 12, 47],
    })
  })

  it('sends only the order and the language for an empty search', () => {
    expect(toRequest(emptySearch(), 'en')).toEqual({
      sort: 'title',
      lang: 'en',
    })
  })

  it('sends the drawn shape as it is', () => {
    expect(toRequest(search({ shape: square }), 'en').shape).toBe(square)
  })

  it('leaves the order and its language out of the facets request', () => {
    const request = toRequest(
      search({
        q: 'bike',
        facets: { ...emptySearch().facets, category: ['mobility'] },
        shape: square,
      }),
      'it',
    )
    expect(toFacetsRequest(request)).toEqual({
      q: 'bike',
      category: ['mobility'],
      shape: square,
    })
  })
})

describe('temporalInterval', () => {
  it('marks an open end with two dots', () => {
    expect(temporalInterval('2020', '')).toBe('2020-01-01/..')
    expect(temporalInterval('', '2021')).toBe('../2021-12-31')
    expect(temporalInterval('', '')).toBeUndefined()
  })

  it('reads a reduced precision as the whole period it names', () => {
    expect(temporalInterval('2020-03', '2020-02')).toBe('2020-03-01/2020-02-29')
    expect(temporalInterval('2021-02-10', '2023-06-15')).toBe(
      '2021-02-10/2023-06-15',
    )
    expect(temporalInterval('', '2021-02')).toBe('../2021-02-28')
  })
})

describe('isCoverageDate', () => {
  it('takes a year, a month or a day that exists', () => {
    for (const date of ['2020', '2020-03', '2020-02-29', '1999-12-31']) {
      expect(isCoverageDate(date)).toBe(true)
    }
  })

  it('refuses anything else, so a link never makes the API answer 400', () => {
    for (const date of [
      '',
      '20x1',
      '202',
      '2020-13',
      '2020-00',
      '2021-02-29',
      '2020-04-31',
      '2020-1-1',
      '2020-03-15T10:00',
    ]) {
      expect(isCoverageDate(date)).toBe(false)
    }
  })
})

describe('activeFilterCount', () => {
  it('counts every facet value, flag, the coverage, the area and the box once', () => {
    const state = search({
      q: 'text',
      facets: {
        ...emptySearch().facets,
        category: ['mobility', 'tourism'],
        access: ['open'],
      },
      geospatial: true,
      from: '2020',
      to: '2021',
      shape: square,
      bbox: [11, 46, 12, 47],
    })
    expect(activeFilterCount(state)).toBe(7)
    expect(activeFilterCount(emptySearch())).toBe(0)
  })
})
