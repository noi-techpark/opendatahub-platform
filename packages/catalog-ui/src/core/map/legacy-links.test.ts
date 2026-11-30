import { describe, expect, it } from 'vitest'
import { currentLayerIds, currentSelectionKeys } from './legacy-links.ts'

const known = ['a.gtfs/routes', 'a.gtfs/stops', 'b.parking']

describe('currentLayerIds', () => {
  it('reads the id of a split distribution as both its entries', () => {
    expect(currentLayerIds(['a.gtfs'], known)).toEqual([
      'a.gtfs/routes',
      'a.gtfs/stops',
    ])
  })

  it('keeps the order of the address and names each layer once', () => {
    expect(
      currentLayerIds(['b.parking', 'a.gtfs', 'a.gtfs/stops'], known),
    ).toEqual(['b.parking', 'a.gtfs/routes', 'a.gtfs/stops'])
  })

  it('leaves an id the map knows, and one that names nothing it has, as it is', () => {
    expect(currentLayerIds(['a.gtfs/stops', 'gone'], known)).toEqual([
      'a.gtfs/stops',
      'gone',
    ])
  })

  it('reads an id as the entries the map has, when it has only one of them', () => {
    expect(currentLayerIds(['a.gtfs'], ['a.gtfs/stops'])).toEqual([
      'a.gtfs/stops',
    ])
  })
})

describe('currentSelectionKeys', () => {
  it('offers the record in each entry of its layer, routes first', () => {
    expect(currentSelectionKeys('a.gtfs:stop/7', known)).toEqual([
      'a.gtfs/routes:stop/7',
      'a.gtfs/stops:stop/7',
    ])
  })

  it('keeps a key whose layer the map knows', () => {
    expect(currentSelectionKeys('b.parking:12', known)).toEqual([
      'b.parking:12',
    ])
    expect(currentSelectionKeys('a.gtfs/stops:7', known)).toEqual([
      'a.gtfs/stops:7',
    ])
  })

  it('keeps a key of a layer the map does not have, and one that is no key', () => {
    expect(currentSelectionKeys('gone:1', known)).toEqual(['gone:1'])
    expect(currentSelectionKeys('nolayer', known)).toEqual(['nolayer'])
  })
})
