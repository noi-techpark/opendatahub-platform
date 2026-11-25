import { describe, expect, it } from 'vitest'
import {
  activeFilterCount,
  effectiveSort,
  emptySearch,
  parseSearch,
  temporalInterval,
  toFacetsRequest,
  toQuery,
  toRequest,
} from './state.ts'

const square = 'POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))'

describe('parseSearch', () => {
  it('reads the deep links of the search box: text and category', () => {
    const state = parseSearch({ q: ' parking ', category: 'mobility' })
    expect(state.q).toBe('parking')
    expect(state.facets.category).toEqual(['mobility'])
  })

  it('drops values the contract does not know and repeats only once', () => {
    const state = parseSearch({
      category: ['tourism', 'tourism', 'weather'],
      standard: 'ftp',
      nature: ['realtime', 'live'],
      lifecycle: ['beta', 'retired'],
      sort: 'popular',
    })
    expect(state.facets).toEqual({
      category: ['tourism'],
      standard: [],
      nature: ['realtime'],
      lifecycle: ['beta'],
      license: [],
    })
    expect(state.sort).toBeUndefined()
  })

  it('keeps any licence, since the list comes from the facets', () => {
    expect(
      parseSearch({ license: ['CC0-1.0', 'CC-BY-4.0'] }).facets.license,
    ).toEqual(['CC0-1.0', 'CC-BY-4.0'])
  })

  it('reads flags only when they are true or false', () => {
    expect(parseSearch({ closed: 'true', geospatial: 'false' })).toMatchObject({
      closed: true,
      geospatial: false,
    })
    expect(parseSearch({ closed: 'yes' }).closed).toBeUndefined()
  })

  it('accepts four-digit years only', () => {
    const state = parseSearch({ from: '2019', to: '20x1' })
    expect(state.from).toBe('2019')
    expect(state.to).toBe('')
  })

  it('reads the shape as WKT and ignores what is not a polygon', () => {
    expect(parseSearch({ shape: square }).shape).toBe(square)
    expect(parseSearch({ shape: 'POINT (1 2)' }).shape).toBeUndefined()
    expect(
      parseSearch({ shape: '{"type":"Polygon","coordinates":[[[1,2]]]}' })
        .shape,
    ).toBeUndefined()
    expect(parseSearch({ shape: 'nope' }).shape).toBeUndefined()
  })
})

describe('the page', () => {
  it('reads a page from 1 and takes anything else as the first', () => {
    expect(parseSearch({ page: '3' }).page).toBe(3)
    for (const page of ['0', '-1', 'x', '2.5', '', '99999']) {
      expect(parseSearch({ page }).page).toBe(1)
    }
    expect(parseSearch({}).page).toBe(1)
  })

  it('goes into the URL from the second page on, and is not part of the request', () => {
    expect(toQuery(parseSearch({ page: '2' }))).toEqual({ page: '2' })
    expect(toQuery(parseSearch({ page: '1' }))).toEqual({})
    expect(toRequest(parseSearch({ page: '4' }), 'en')).toEqual({
      sort: 'title',
      lang: 'en',
    })
  })
})

describe('toQuery', () => {
  it('round-trips the state through the URL', () => {
    const state = parseSearch({
      q: 'bike',
      category: ['mobility', 'tourism'],
      closed: 'false',
      geospatial: 'true',
      from: '2020',
      sort: 'modified',
      shape: square,
    })
    expect(parseSearch(toQuery(state))).toEqual(state)
  })

  it('leaves out what is not set', () => {
    expect(toQuery(emptySearch())).toEqual({})
  })
})

describe('effectiveSort', () => {
  it('is relevance with a text or a shape, the title otherwise', () => {
    expect(effectiveSort(parseSearch({ q: 'a' }))).toBe('relevance')
    expect(effectiveSort(emptySearch())).toBe('title')
    expect(effectiveSort(parseSearch({ shape: square }))).toBe('relevance')
  })

  it('keeps a chosen order, and replaces relevance when there is nothing to rank', () => {
    expect(effectiveSort(parseSearch({ q: 'a', sort: 'modified' }))).toBe(
      'modified',
    )
    expect(effectiveSort(parseSearch({ sort: 'relevance' }))).toBe('title')
  })
})

describe('toRequest', () => {
  it('names the language and the order, and carries every filter', () => {
    const request = toRequest(
      parseSearch({
        q: 'parking',
        category: 'mobility',
        standard: 'gtfs',
        nature: 'archive',
        lifecycle: 'beta',
        license: 'CC0-1.0',
        closed: 'true',
        geospatial: 'true',
        from: '2019',
        to: '2021',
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
      closed: true,
      geospatial: true,
      temporal: '2019-01-01/2021-12-31',
    })
  })

  it('sends only the order and the language for an empty search', () => {
    expect(toRequest(emptySearch(), 'en')).toEqual({
      sort: 'title',
      lang: 'en',
    })
  })

  it('sends the drawn shape as it is', () => {
    expect(toRequest(parseSearch({ shape: square }), 'en').shape).toBe(square)
  })

  it('leaves the order and its language out of the facets request', () => {
    const request = toRequest(
      parseSearch({ q: 'bike', category: 'mobility', shape: square }),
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
})

describe('activeFilterCount', () => {
  it('counts every facet value, flag, the coverage and the area once', () => {
    const state = parseSearch({
      q: 'text',
      category: ['mobility', 'tourism'],
      closed: 'false',
      geospatial: 'true',
      from: '2020',
      to: '2021',
      shape: square,
    })
    expect(activeFilterCount(state)).toBe(6)
    expect(activeFilterCount(emptySearch())).toBe(0)
  })
})
