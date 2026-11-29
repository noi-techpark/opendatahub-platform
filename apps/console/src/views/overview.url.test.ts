import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { mapWidgetUrl } from './overview.url.ts'

const schema = mapWidgetUrl('w-1')

describe('the URL schema of a map widget on the dashboard', () => {
  it('reads and writes the same link, and keeps what is not its own', () => {
    const link =
      '?utm_source=mail&w-1.layers=parking,transit&w-1.map=11/46.5/11.35&w-1.sel=parking:7&w-1.q=park'
    const state = schema.read(link)
    expect(state).toEqual({
      layers: ['parking', 'transit'],
      map: { center: [11.35, 46.5], zoom: 11 },
      sel: { layer: 'parking', id: '7' },
      q: 'park',
    })
    expect(serialize(schema.write(state, link))).toBe(link.slice(1))
  })

  it('keeps two maps apart', () => {
    const link = '?w-1.layers=a&w-2.layers=b&w-2.q=bus'
    expect(schema.read(link)).toMatchObject({ layers: ['a'], q: '' })
    expect(mapWidgetUrl('w-2').read(link)).toMatchObject({
      layers: ['b'],
      q: 'bus',
    })
    expect(
      serialize(
        schema.write({ ...schema.read(link), layers: undefined }, link),
      ),
    ).toBe('w-2.layers=b&w-2.q=bus')
  })

  it('drops what is invalid and omits defaults', () => {
    expect(
      schema.read('?w-1.map=north&w-1.sel=x&w-1.q=' + 'q'.repeat(81)),
    ).toEqual({
      layers: undefined,
      map: undefined,
      sel: undefined,
      q: '',
    })
    expect(serialize(schema.write(schema.defaults()))).toBe('')
  })
})
