import { describe, expect, it } from 'vitest'
import type { Dataset, DatasetSummary, Distribution } from '../types.ts'
import {
  distributionLayers,
  liveCandidates,
  liveKindOf,
  liveLayer,
  previewKeys,
} from './layers.ts'
import { layerColor, layerInitial } from './layer-colors.ts'

const entryTitles = { routes: 'Routes', stops: 'Stops' }

const preview = {
  tiles:
    'https://catalog.example/tiles/layer/parking.inventory/{z}/{x}/{y}.pbf?enableclustering=true',
  layers: ['points'],
  minzoom: 4,
  maxzoom: 16,
}

function distribution(
  id: string,
  over: Partial<Omit<Distribution, 'enhancement'>> & {
    enhancement?: Partial<Distribution['enhancement']>
  },
): Distribution {
  return {
    id,
    datasetId: id.split('.')[0],
    detail: { en: { title: `Title of ${id}` }, it: { title: `Titolo ${id}` } },
    standard: { name: 'opendatahub-content' },
    mediaType: 'application/json',
    nature: 'static',
    accessURL: `https://api.example/${id}`,
    ...over,
    enhancement: {
      facts: [],
      ...over.enhancement,
    } as Distribution['enhancement'],
  } as unknown as Distribution
}

const gtfsRt = distribution('transit.gtfs-rt-vehicle-positions-json', {
  nature: 'realtime',
  standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
  accessURL: 'https://gtfs.example/vehicle-positions',
})
const siri = distribution('transit.siri-vm', {
  nature: 'realtime',
  standard: { name: 'siri', entity: 'VM' },
  mediaType: 'application/xml',
  accessURL: 'https://siri.example/vm?datasetId=X',
})
const parking = distribution('parking.inventory', {
  enhancement: { preview, bbox: [11, 46, 12, 47] },
})

describe('distributionLayers', () => {
  it('turns a distribution with tiles into a tiles layer', () => {
    const { layers, live } = distributionLayers(
      { distributions: [parking] },
      { lang: 'it', entryTitles },
    )
    expect(live).toEqual([])
    expect(layers).toEqual([
      {
        id: 'parking.inventory',
        title: 'Titolo parking.inventory',
        kind: 'parking.inventory',
        color: 'map-kind-1',
        initial: undefined,
        source: {
          type: 'tiles',
          url: preview.tiles,
          layers: ['points'],
          minzoom: 4,
          maxzoom: 16,
          bounds: [11, 46, 12, 47],
          serverClustering: true,
        },
        meta: {
          datasetId: 'parking',
          distributionId: 'parking.inventory',
          standard: 'opendatahub-content',
          nature: 'static',
        },
      },
    ])
  })

  it('lets the page add parameters to the tile address', () => {
    const { layers } = distributionLayers(
      { distributions: [parking] },
      {
        lang: 'en',
        entryTitles,
        previewUrl: (tiles, id) => `${tiles.tiles}&for=${id}`,
      },
    )
    expect(layers[0]!.source).toMatchObject({
      url: `${preview.tiles}&for=parking.inventory`,
    })
  })

  it('leaves out an invalid extent', () => {
    const { layers } = distributionLayers(
      {
        distributions: [
          distribution('parking.inventory', {
            enhancement: { preview, bbox: [12, 47, 11, 46] },
          }),
        ],
      },
      { lang: 'en', entryTitles },
    )
    expect(layers[0]!.source).not.toHaveProperty('bounds')
  })

  it('turns a vehicle feed a browser can read into a live layer and the feed to read', () => {
    const { layers, live } = distributionLayers(
      { distributions: [gtfsRt, siri] },
      { lang: 'en', entryTitles },
    )
    expect(layers.map((layer) => layer.source)).toEqual([
      { type: 'live', features: [] },
      { type: 'live', features: [] },
    ])
    expect(live).toEqual([
      {
        layerId: 'transit.gtfs-rt-vehicle-positions-json',
        url: 'https://gtfs.example/vehicle-positions',
        kind: 'gtfs-rt-json',
        intervalMs: 20_000,
      },
      {
        layerId: 'transit.siri-vm',
        url: 'https://siri.example/vm?datasetId=X',
        kind: 'siri-vm-xml',
        intervalMs: 20_000,
      },
    ])
  })

  it.each([
    [
      'GTFS-RT in a media type it does not read',
      { mediaType: 'application/octet-stream' },
    ],
    [
      'GTFS-RT trip updates',
      { standard: { name: 'gtfs-rt', entity: 'TripUpdate' } },
    ],
    [
      'SIRI estimated timetable',
      {
        standard: { name: 'siri', entity: 'ET' },
        mediaType: 'application/xml',
      },
    ],
    ['a feed with no address a browser may open', { accessURL: 'ftp://x/y' }],
  ])('gives nothing for %s, and no error', (_, over) => {
    const feed = { ...gtfsRt, ...over } as Distribution
    expect(
      distributionLayers(
        { distributions: [feed] },
        { lang: 'en', entryTitles },
      ),
    ).toEqual({ layers: [], live: [], members: {} })
  })

  it('gives nothing for a static distribution with no tiles', () => {
    const plain = distribution('transit.timetable', {})
    expect(
      distributionLayers(
        { distributions: [plain] },
        { lang: 'en', entryTitles },
      ).layers,
    ).toEqual([])
  })

  it('draws a transit distribution as its routes and its stops, each with its own colour', () => {
    const network = distribution('transit.gtfs-static', {
      standard: { name: 'gtfs' },
      enhancement: { preview: { ...preview, layers: ['shapes', 'stops'] } },
    })
    const { layers, members } = distributionLayers(
      { distributions: [network] },
      { lang: 'en', entryTitles },
    )
    expect(layers.map((layer) => [layer.id, layer.title, layer.color])).toEqual(
      [
        ['transit.gtfs-static/routes', 'Routes', 'map-kind-1'],
        ['transit.gtfs-static/stops', 'Stops', 'map-kind-2'],
      ],
    )
    expect(layers[1]!.marker).toEqual({ symbol: 'stop' })
    expect(layers[0]!.meta).toMatchObject({
      distributionId: 'transit.gtfs-static',
    })
    expect(members).toEqual({
      'transit.gtfs-static': [
        'transit.gtfs-static/routes',
        'transit.gtfs-static/stops',
      ],
    })
  })

  it('puts a network and its live positions side by side, each with its own colour', () => {
    const network = distribution('transit.gtfs-static', {
      standard: { name: 'gtfs' },
      enhancement: { preview },
    })
    const { layers, live } = distributionLayers(
      { distributions: [network, gtfsRt] },
      { lang: 'en', entryTitles },
    )
    expect(layers.map((layer) => [layer.id, layer.color])).toEqual([
      ['transit.gtfs-static', 'map-kind-1'],
      ['transit.gtfs-rt-vehicle-positions-json', 'map-kind-2'],
    ])
    expect(live.map((feed) => feed.layerId)).toEqual([
      'transit.gtfs-rt-vehicle-positions-json',
    ])
  })

  describe('a dataset', () => {
    const merged = {
      tiles:
        'https://catalog.example/tiles/layers/{z}/{x}/{y}.pbf?keys=transit.gtfs-static,transit.netex&operationmode=pointsandtracks',
      layers: ['stations'],
      minzoom: 4,
      maxzoom: 16,
    }
    const dataset = {
      id: 'transit',
      detail: { en: { title: 'Public transport' } },
      bbox: [10, 45, 13, 47],
      preview: merged,
      distributions: [
        {
          id: 'transit.gtfs-static',
          title: { en: 'GTFS', it: 'GTFS statico' },
          standard: { name: 'gtfs' },
          nature: 'static',
        },
      ],
    } as unknown as Dataset

    it('is one tiles layer whose children are the distributions of its merged preview', () => {
      const { layers } = distributionLayers(
        { datasets: [dataset] },
        { lang: 'it', entryTitles },
      )
      expect(layers).toHaveLength(1)
      const [layer] = layers
      expect(layer).toMatchObject({
        id: 'transit',
        title: 'Public transport',
        source: { type: 'tiles', url: merged.tiles, bounds: [10, 45, 13, 47] },
      })
      expect(layer!.children?.map((child) => [child.id, child.title])).toEqual([
        ['transit.gtfs-static', 'GTFS statico'],
        ['transit.netex', 'Netex'],
      ])
      expect(layer!.children![0]!.meta).toEqual({
        datasetId: 'transit',
        distributionId: 'transit.gtfs-static',
        standard: 'gtfs',
        nature: 'static',
      })
    })

    it('reads from a summary as well, which names no distribution', () => {
      const summary = {
        ...dataset,
        distributions: undefined,
      } as unknown as DatasetSummary
      const { layers } = distributionLayers(
        { datasets: [summary] },
        { lang: 'en', entryTitles },
      )
      expect(layers[0]!.children!.map((child) => child.id)).toEqual([
        'transit.gtfs-static',
        'transit.netex',
      ])
    })

    it('is nothing without a preview', () => {
      const bare = { ...dataset, preview: undefined } as unknown as Dataset
      expect(
        distributionLayers({ datasets: [bare] }, { lang: 'en', entryTitles })
          .layers,
      ).toEqual([])
    })

    it('keeps the live feeds of its realtime distributions beside it, and draws a static distribution once', () => {
      const own = distribution('transit.gtfs-static', {
        enhancement: { preview },
      })
      const { layers, live } = distributionLayers(
        { datasets: [dataset], distributions: [own, gtfsRt] },
        { lang: 'en', entryTitles },
      )
      expect(layers.map((layer) => layer.id)).toEqual([
        'transit',
        'transit.gtfs-rt-vehicle-positions-json',
      ])
      expect(live).toHaveLength(1)
    })

    it('numbers colours across the children, so every layer of the legend differs', () => {
      const { layers } = distributionLayers(
        { datasets: [dataset], distributions: [gtfsRt] },
        { lang: 'en', entryTitles },
      )
      expect(layers[0]!.color).toBe('map-kind-1')
      expect(layers[0]!.children!.map((child) => child.color)).toEqual([
        'map-kind-2',
        'map-kind-3',
      ])
      expect(layers[1]!.color).toBe('map-kind-4')
    })

    it('is its routes and its stops when its preview has them, and the dataset itself only for what is left', () => {
      const transit = {
        ...dataset,
        preview: {
          ...merged,
          layers: ['service_links', 'shapes', 'stop_places', 'stops'],
        },
      } as unknown as Dataset
      const { layers, members } = distributionLayers(
        { datasets: [transit] },
        { lang: 'en', entryTitles },
      )
      expect(layers.map((layer) => layer.id)).toEqual([
        'transit/routes',
        'transit/stops',
      ])
      expect(members).toEqual({ transit: ['transit/routes', 'transit/stops'] })
      const mixed = {
        ...dataset,
        preview: { ...merged, layers: ['points', 'stops'] },
      } as unknown as Dataset
      const rest = distributionLayers(
        { datasets: [mixed] },
        { lang: 'en', entryTitles },
      ).layers
      expect(rest.map((layer) => layer.id)).toEqual([
        'transit/stops',
        'transit',
      ])
      expect(rest[1]!.children?.map((child) => child.id)).toEqual([
        'transit.gtfs-static',
        'transit.netex',
      ])
    })
  })
})

describe('previewKeys', () => {
  it('reads the keys of a merged tile address', () => {
    expect(previewKeys('https://x/{z}.pbf?a=1&keys=p.a%2Cp.b,p.c&b=2')).toEqual(
      ['p.a', 'p.b', 'p.c'],
    )
    expect(previewKeys('https://x/layer/p.a/{z}.pbf')).toEqual([])
  })
})

describe('liveKindOf', () => {
  it('reads GTFS-RT vehicle positions as protobuf, and no other entity', () => {
    const protobuf = { ...gtfsRt, mediaType: 'application/x-protobuf' }
    expect(liveKindOf(protobuf)).toEqual({
      url: gtfsRt.accessURL,
      kind: 'gtfs-rt-protobuf',
    })
    expect(
      liveKindOf({
        ...protobuf,
        standard: { name: 'gtfs-rt', entity: 'TripUpdate' },
      } as Distribution),
    ).toBeUndefined()
  })

  it('needs the VehiclePosition entity of a GTFS-RT feed', () => {
    expect(liveKindOf(gtfsRt)?.kind).toBe('gtfs-rt-json')
    expect(
      liveKindOf({ ...gtfsRt, standard: { name: 'gtfs-rt' } }),
    ).toBeUndefined()
  })
})

describe('layer colours', () => {
  it('cycle through the eight tokens and add a letter after them', () => {
    expect(layerColor(0)).toBe('map-kind-1')
    expect(layerColor(8)).toBe('map-kind-1')
    expect(layerInitial(7)).toBeUndefined()
    expect(layerInitial(8)).toBe('A')
    expect(layerInitial(16)).toBe('B')
  })
})

describe('liveLayer', () => {
  it('is the layer of a vehicle feed and the feed to read, from a summary as well as a distribution', () => {
    const made = liveLayer(gtfsRt, 'Vehicles')!
    expect(made.layer).toMatchObject({
      id: 'transit.gtfs-rt-vehicle-positions-json',
      title: 'Vehicles',
      source: { type: 'live', features: [] },
      meta: { datasetId: 'transit', nature: 'realtime', standard: 'gtfs-rt' },
    })
    expect(made.live.layerId).toBe(made.layer.id)
  })

  it('is nothing for a distribution whose feed a browser cannot read', () => {
    expect(
      liveLayer({ ...gtfsRt, mediaType: 'application/octet-stream' }, 'x'),
    ).toBeUndefined()
  })
})

describe('liveCandidates', () => {
  it('keeps the vehicle feeds that are not retired and drops every other distribution', () => {
    const summary = (item: Distribution, lifecycle = 'supported') =>
      ({ ...item, lifecycle }) as Distribution & { lifecycle: 'supported' }
    const alerts = {
      ...gtfsRt,
      id: 'transit.alerts',
      standard: { name: 'gtfs-rt', entity: 'Alert' },
    } as Distribution
    expect(
      liveCandidates([
        summary(gtfsRt),
        summary(siri, 'retired'),
        summary(alerts),
        summary(parking),
      ]).map((item) => item.id),
    ).toEqual(['transit.gtfs-rt-vehicle-positions-json'])
  })
})
