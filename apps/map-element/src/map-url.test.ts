import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { mapElementUrl, urlPrefixOf } from './map-url.ts'

describe('the URL schema of the element', () => {
  it('reads and writes the same link, and keeps what is not its own', () => {
    const link =
      '?utm_source=mail&layers=parking,transit&map=11/46.5/11.35&sel=parking:7&q=park'
    const state = mapElementUrl.read(link)
    expect(state).toEqual({
      layers: ['parking', 'transit'],
      map: { center: [11.35, 46.5], zoom: 11 },
      sel: { layer: 'parking', id: '7' },
      q: 'park',
    })
    expect(serialize(mapElementUrl.write(state, link))).toBe(link.slice(1))
  })

  it('tells all layers on from none on', () => {
    expect(mapElementUrl.read('').layers).toBeUndefined()
    expect(mapElementUrl.read('?layers=').layers).toEqual([])
  })

  it('drops what is invalid and omits defaults', () => {
    const state = mapElementUrl.read(
      '?map=north&sel=nolayer&q=' + 'x'.repeat(81),
    )
    expect(state).toEqual({
      layers: undefined,
      map: undefined,
      sel: undefined,
      q: '',
    })
    expect(serialize(mapElementUrl.write(mapElementUrl.defaults()))).toBe('')
  })

  it('names its parameters under the host prefix, and leaves the others alone', () => {
    const schema = mapElementUrl.withPrefix('m.')
    const state = schema.read('?layers=x&m.layers=a&m.q=park')
    expect(state.layers).toEqual(['a'])
    expect(state.q).toBe('park')
    expect(
      serialize(
        schema.write({ ...state, q: '' }, '?layers=x&m.layers=a&m.q=park'),
      ),
    ).toBe('layers=x&m.layers=a')
  })
})

describe('urlPrefixOf', () => {
  it.each([
    ['m.', 'm.'],
    ['map-1_', 'map-1_'],
    ['', undefined],
    ['a b', undefined],
    ['a&b=', undefined],
    ['x'.repeat(33), undefined],
  ])('takes %j as %j', (value, prefix) => {
    expect(urlPrefixOf(value)).toBe(prefix)
  })
})
