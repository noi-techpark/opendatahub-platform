import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { mapUrl } from './map.url.ts'

describe('the URL of a map tab', () => {
  it('reads and writes the layers on, the view and the record', () => {
    const link =
      'layers=parking-stations.inventory&map=13.5/46.4983/11.3548&sel=parking-stations.inventory:node/42'
    const state = mapUrl.read(`?${link}`)
    expect(state).toEqual({
      layers: ['parking-stations.inventory'],
      map: { zoom: 13.5, center: [11.3548, 46.4983] },
      sel: { layer: 'parking-stations.inventory', id: 'node/42' },
    })
    expect(serialize(mapUrl.write(state, `?${link}`))).toBe(link)
  })

  it('tells every layer on from none: an absent layers is all, layers= is none', () => {
    expect(mapUrl.read('').layers).toBeUndefined()
    expect(mapUrl.read('?layers=').layers).toEqual([])
    expect(serialize(mapUrl.write({ layers: [] }))).toBe('layers=')
    expect(serialize(mapUrl.write({ layers: undefined }, '?layers=a'))).toBe('')
  })

  it('drops an invalid view and record, keeps unknown parameters, and omits defaults', () => {
    const state = mapUrl.read('?map=30/46/11&sel=nolayer&utm_source=mail')
    expect(state.map).toBeUndefined()
    expect(state.sel).toBeUndefined()
    expect(serialize(mapUrl.write(mapUrl.defaults(), '?utm_source=mail'))).toBe(
      'utm_source=mail',
    )
  })

  it('pushes a selection and replaces the layers and the view', () => {
    const before = mapUrl.defaults()
    expect(
      mapUrl.diff(before, { ...before, sel: { layer: 'a', id: '1' } }).history,
    ).toBe('push')
    expect(mapUrl.diff(before, { ...before, layers: ['a'] }).history).toBe(
      'replace',
    )
    expect(
      mapUrl.diff(before, {
        ...before,
        map: { zoom: 5, center: [11, 46] },
      }).history,
    ).toBe('replace')
  })
})
