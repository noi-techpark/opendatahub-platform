import { describe, expect, it } from 'vitest'
import { liveSpec } from './preview-layers.ts'

const subject = {
  id: 'd.vp',
  datasetId: 'd',
  standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
  mediaType: 'application/json',
  nature: 'realtime',
  accessURL: 'https://feeds.example/vp',
} as const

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
      meta: { href: '/distributions/d.vp', datasetId: 'd' },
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
