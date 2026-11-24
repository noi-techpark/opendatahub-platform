import { describe, expect, it } from 'vitest'
import {
  activeFilterCount,
  effectiveSort,
  emptySearch,
  parseSearch,
  temporalInterval,
  toQuery,
  toRequest,
} from './state.ts'
import { rectangle } from './shape.ts'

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

  it('ignores a shape that is not a polygon', () => {
    expect(
      parseSearch({ shape: '{"type":"Point","coordinates":[1,2]}' }).shape,
    ).toBeUndefined()
    expect(
      parseSearch({ shape: '{"type":"Polygon","coordinates":[[[1,2]]]}' })
        .shape,
    ).toBeUndefined()
    expect(parseSearch({ shape: 'nope' }).shape).toBeUndefined()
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
      shape: JSON.stringify(rectangle(11, 46, 12, 47)),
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
    expect(
      effectiveSort(
        parseSearch({ shape: JSON.stringify(rectangle(1, 2, 3, 4)) }),
      ),
    ).toBe('relevance')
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

  it('sends the drawn shape', () => {
    const shape = rectangle(11, 46, 12, 47)
    expect(
      toRequest(parseSearch({ shape: JSON.stringify(shape) }), 'en').shape,
    ).toEqual(shape)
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
      shape: JSON.stringify(rectangle(1, 2, 3, 4)),
    })
    expect(activeFilterCount(state)).toBe(6)
    expect(activeFilterCount(emptySearch())).toBe(0)
  })
})
