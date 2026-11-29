import { defineUrlSchema, serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { mapUrlFields, mapUrlNames } from './url.ts'

describe('the map parameters of the apps', () => {
  const schema = defineUrlSchema(mapUrlFields)

  it('are layers, map and sel', () => {
    expect(mapUrlNames).toEqual({
      layers: 'layers',
      view: 'map',
      selection: 'sel',
    })
    expect(Object.keys(mapUrlFields)).toEqual(['layers', 'map', 'sel'])
  })

  it('read and write the links of today', () => {
    const query = 'layers=acc,park&map=12/46.5/11.35&sel=acc:acc-7'
    const state = schema.read(query)
    expect(state).toEqual({
      layers: ['acc', 'park'],
      map: { zoom: 12, center: [11.35, 46.5] },
      sel: { layer: 'acc', id: 'acc-7' },
    })
    expect(serialize(schema.write(state))).toBe(query)
  })

  it('tell all layers (absent) from none (empty)', () => {
    expect(schema.read('').layers).toBeUndefined()
    expect(schema.read('layers=').layers).toEqual([])
    expect(serialize(schema.write({ layers: [] }))).toBe('layers=')
  })
})
