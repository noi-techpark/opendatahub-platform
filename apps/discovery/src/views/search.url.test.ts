import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { searchUrl } from './search.url.ts'

const square = 'POLYGON((11 46,12 46,12 47,11 47,11 46))'

describe('the URL of the search', () => {
  it('reads and writes the same link', () => {
    const link =
      'utm_source=mail&q=park&category=mobility&category=tourism&standard=gtfs&nature=realtime&lifecycle=beta&license=CC0-1.0&access=open&access=partly&geospatial=true&from=2019&to=2021-06&sort=modified&page=2'
    const state = searchUrl.read(`?${link}`)
    expect(state).toMatchObject({
      q: 'park',
      category: ['mobility', 'tourism'],
      standard: ['gtfs'],
      nature: ['realtime'],
      lifecycle: ['beta'],
      license: ['CC0-1.0'],
      access: ['open', 'partly'],
      geospatial: true,
      from: '2019',
      to: '2021-06',
      sort: 'modified',
      page: 2,
    })
    expect(serialize(searchUrl.write(state, `?${link}`))).toBe(link)
  })

  it('keeps the parameters it does not own where they stand', () => {
    const state = searchUrl.read('?q=park&page=2')
    const written = searchUrl.write(
      { ...state, page: 3 },
      '?utm_source=mail&q=park&page=2&ref=a',
    )
    expect(serialize(written)).toBe('utm_source=mail&q=park&page=3&ref=a')
  })

  it('writes nothing for the default state', () => {
    expect(serialize(searchUrl.write(searchUrl.defaults()))).toBe('')
    expect(
      serialize(searchUrl.write({ page: 1, sort: undefined }, '?page=1')),
    ).toBe('')
  })

  it('drops what is invalid, parameter by parameter', () => {
    const state = searchUrl.read(
      '?page=0&sort=nonsense&category=weather&category=tourism&standard=ftp&nature=live&lifecycle=retired&access=maybe&access=closed&geospatial=1&from=20x1&to=2021-02-30&bbox=1,2,3&shape=POINT(1 2)',
    )
    expect(state.page).toBe(1)
    expect(state.sort).toBeUndefined()
    expect(state.category).toEqual(['tourism'])
    expect(state.standard).toEqual([])
    expect(state.nature).toEqual([])
    expect(state.lifecycle).toEqual([])
    expect(state.access).toEqual(['closed'])
    expect(state.geospatial).toBeUndefined()
    expect(state.from).toBe('')
    expect(state.to).toBe('')
    expect(state.bbox).toBeUndefined()
    expect(state.shape).toBeUndefined()
    expect(searchUrl.read('?page=2.5').page).toBe(1)
    expect(searchUrl.read('?page=-1').page).toBe(1)
  })

  it('repeats a facet and does not repeat its values', () => {
    const state = searchUrl.read('?category=mobility&category=mobility')
    expect(state.category).toEqual(['mobility'])
    expect(
      serialize(searchUrl.write({ license: ['CC0-1.0', 'CC-BY-4.0'] })),
    ).toBe('license=CC0-1.0&license=CC-BY-4.0')
  })

  it('takes a WKT area as the catalog does and writes it without spaces', () => {
    const state = searchUrl.read(
      `?shape=${encodeURIComponent('POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))')}`,
    )
    expect(state.shape?.type).toBe('Polygon')
    expect(serialize(searchUrl.write(state))).toBe(
      `shape=POLYGON%28%2811+46,12+46,12+47,11+47,11+46%29%29`,
    )
    expect(searchUrl.read(`?shape=${square}`).shape).toEqual(state.shape)
  })

  it('refuses the GeoJSON area of an older link', () => {
    const polygon =
      '{"type":"Polygon","coordinates":[[[1,2],[3,2],[3,4],[1,2]]]}'
    expect(
      searchUrl.read(`?shape=${encodeURIComponent(polygon)}`).shape,
    ).toBeUndefined()
  })

  it('reads a box as the catalog writes it', () => {
    const state = searchUrl.read('?bbox=11.3,46.47,11.38,46.52')
    expect(state.bbox).toEqual([11.3, 46.47, 11.38, 46.52])
    expect(serialize(searchUrl.write(state))).toBe(
      'bbox=11.3,46.47,11.38,46.52',
    )
  })

  it('pushes a history entry for a filter, a page and a sort, and replaces the typing', () => {
    const before = searchUrl.defaults()
    for (const change of [
      { category: ['mobility'] },
      { page: 2 },
      { sort: 'title' as const },
      { access: ['closed'] },
      { from: '2020' },
    ]) {
      expect(searchUrl.diff(before, { ...before, ...change }).history).toBe(
        'push',
      )
    }
    expect(searchUrl.diff(before, { ...before, q: 'park' }).history).toBe(
      'replace',
    )
  })

  it('has no parameter for the map, which the search page does not draw', () => {
    expect(Object.keys(searchUrl.fields)).not.toContain('layers')
  })
})
