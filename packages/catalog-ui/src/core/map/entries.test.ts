import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { describe, expect, it } from 'vitest'
import {
  entryBase,
  entryColor,
  entryId,
  paintEntries,
  splitEntries,
  type EntryTitles,
} from './entries.ts'

const titles: EntryTitles = { routes: 'Routes', stops: 'Stops' }

function tiles(layers: string[], over: Partial<MapLayerSpec> = {}) {
  return {
    id: 'transit.gtfs',
    title: 'GTFS',
    meta: { distributionId: 'transit.gtfs' },
    source: {
      type: 'tiles' as const,
      url: 'https://tiles.example/{z}/{x}/{y}.pbf',
      layers,
      serverClustering: true,
    },
    ...over,
  } satisfies MapLayerSpec
}

describe('splitEntries', () => {
  it('draws the shapes and the stops of a feed as a switch each', () => {
    const parts = splitEntries(tiles(['shapes', 'stops']), titles)
    expect(parts.map((part) => [part.id, part.title])).toEqual([
      ['transit.gtfs/routes', 'Routes'],
      ['transit.gtfs/stops', 'Stops'],
    ])
    expect(parts.map((part) => part.source)).toEqual([
      expect.objectContaining({ layers: ['shapes'], serverClustering: true }),
      expect.objectContaining({ layers: ['stops'], serverClustering: true }),
    ])
    expect(parts.map((part) => part.meta)).toEqual([
      { distributionId: 'transit.gtfs' },
      { distributionId: 'transit.gtfs' },
    ])
  })

  it('gives only the stops a symbol', () => {
    const [routes, stops] = splitEntries(tiles(['shapes', 'stops']), titles)
    expect(routes).not.toHaveProperty('marker')
    expect(stops!.marker).toEqual({ symbol: 'stop' })
  })

  it('groups the source layers of a NeTEx preview the same way', () => {
    const parts = splitEntries(
      tiles(['service_links', 'stop_places', 'stops']),
      titles,
    )
    expect(parts.map((part) => part.id)).toEqual([
      'transit.gtfs/routes',
      'transit.gtfs/stops',
    ])
    expect(parts[1]!.source).toMatchObject({
      layers: ['stop_places', 'stops'],
    })
  })

  it('keeps what no entry names as the layer it was, with its children', () => {
    const children = [{ id: 'a', title: 'A' }]
    const parts = splitEntries(
      tiles(['points', 'shapes', 'stations'], { children }),
      titles,
    )
    expect(parts.map((part) => part.id)).toEqual([
      'transit.gtfs/routes',
      'transit.gtfs',
    ])
    expect(parts[1]).toMatchObject({
      children,
      source: { layers: ['points', 'stations'] },
    })
  })

  it('gives each entry the distributions of a merged preview under the same ids, with a kind and symbol of its own', () => {
    const children = [{ id: 'd.gtfs', title: 'GTFS' }]
    const [routes, stops] = splitEntries(
      tiles(['shapes', 'stops'], { children }),
      titles,
    )
    expect(routes!.children).toEqual([
      { id: 'd.gtfs', title: 'GTFS', kind: 'd.gtfs/routes' },
    ])
    expect(stops!.children).toEqual([
      {
        id: 'd.gtfs',
        title: 'GTFS',
        kind: 'd.gtfs/stops',
        marker: { symbol: 'stop' },
      },
    ])
  })

  it('colours every part from the place of the layer in its map when it is given one', () => {
    const parts = paintEntries(
      splitEntries(tiles(['points', 'shapes', 'stops']), titles),
      tiles(['points', 'shapes', 'stops']),
      9,
    )
    expect(parts.map((part) => [part.id, part.color, part.initial])).toEqual([
      ['transit.gtfs/routes', 'map-kind-2', 'A'],
      ['transit.gtfs/stops', 'map-kind-6', 'A'],
      ['transit.gtfs', 'map-kind-2', 'A'],
    ])
    expect(
      paintEntries(
        splitEntries(tiles(['points']), titles),
        tiles(['points']),
        1,
      ),
    ).toMatchObject([{ id: 'transit.gtfs', color: 'map-kind-2' }])
  })

  it.each([
    ['a preview with none of them', tiles(['points'])],
    [
      'a layer with no tiles',
      { id: 'live', title: 'Live', source: { type: 'live', features: [] } },
    ],
    ['a layer with no source', { id: 'group', title: 'Group' }],
  ] satisfies Array<[string, MapLayerSpec]>)(
    'leaves %s as it is',
    (_, layer) => {
      expect(splitEntries(layer, titles)).toEqual([layer])
    },
  )
})

describe('entry ids', () => {
  it('name the layer they were made from', () => {
    expect(entryBase(entryId('transit.gtfs', 'stops'))).toBe('transit.gtfs')
    expect(entryBase('transit.gtfs')).toBe('transit.gtfs')
  })

  it('colour the stops apart from the routes of the same layer', () => {
    expect(entryColor(0, 'routes')).toBe('map-kind-1')
    expect(entryColor(0, 'stops')).toBe('map-kind-5')
    expect(entryColor(6, 'stops')).toBe('map-kind-3')
  })
})
