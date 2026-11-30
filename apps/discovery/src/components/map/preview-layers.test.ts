import { describe, expect, it } from 'vitest'
import { liveSpec, tileLayers } from './preview-layers.ts'

const subject = {
  id: 'd.vp',
  datasetId: 'd',
  standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
  mediaType: 'application/json',
  nature: 'realtime',
  accessURL: 'https://feeds.example/vp',
} as const

const titles = { routes: 'Routes', stops: 'Stops' }

describe('tileLayers', () => {
  const preview = {
    tiles: 'https://tiles.example/layer/d.gtfs/{z}/{x}/{y}.pbf',
    layers: ['shapes', 'stops'],
    minzoom: 4,
    maxzoom: 16,
  }

  it('is one layer for a preview with no routes or stops, in the colour of its place', () => {
    const [only, ...more] = tileLayers(
      { id: 'd.p', title: 'Parking', preview: { ...preview, layers: ['p'] } },
      1,
      '/distributions/d.p',
      titles,
    )
    expect(more).toEqual([])
    expect(only).toMatchObject({
      id: 'd.p',
      title: 'Parking',
      color: 'map-kind-2',
      meta: { href: '/distributions/d.p', sourceTitle: 'Parking' },
      source: { type: 'tiles', layers: ['p'], serverClustering: true },
    })
  })

  it('is the routes and the stops of a feed, each with a switch, a colour and the page of the distribution', () => {
    const parts = tileLayers(
      { id: 'd.gtfs', title: 'GTFS', preview, bbox: [10, 45, 12, 47] },
      0,
      '/distributions/d.gtfs',
      titles,
    )
    expect(parts.map((part) => [part.id, part.title, part.color])).toEqual([
      ['d.gtfs/routes', 'Routes', 'map-kind-1'],
      ['d.gtfs/stops', 'Stops', 'map-kind-5'],
    ])
    expect(parts[1]!.marker).toEqual({ symbol: 'stop' })
    expect(parts[1]!.source).toMatchObject({
      layers: ['stops'],
      bounds: [10, 45, 12, 47],
    })
    expect(parts[0]!.meta).toEqual({
      href: '/distributions/d.gtfs',
      sourceTitle: 'GTFS',
    })
  })
})

describe('liveSpec', () => {
  it('is a callout layer with the colour, the page of the distribution and the feed to poll', () => {
    const made = liveSpec(
      subject,
      'Vehicles',
      { color: 'map-kind-3', initial: 'A' },
      '/distributions/d.vp',
    )!
    expect(made.spec).toMatchObject({
      id: 'd.vp',
      title: 'Vehicles',
      color: 'map-kind-3',
      initial: 'A',
      source: { type: 'live', marker: 'callout', features: [] },
      meta: {
        href: '/distributions/d.vp',
        datasetId: 'd',
        sourceTitle: 'Vehicles',
      },
    })
    expect(made.feed).toMatchObject({
      layerId: 'd.vp',
      url: 'https://feeds.example/vp',
      kind: 'gtfs-rt-json',
    })
  })

  it('is nothing for a feed the map cannot draw', () => {
    expect(
      liveSpec(
        { ...subject, standard: { name: 'gtfs-rt', entity: 'Alert' } },
        'Alerts',
        { color: 'map-kind-1' },
        '/distributions/d.alerts',
      ),
    ).toBeUndefined()
  })
})
