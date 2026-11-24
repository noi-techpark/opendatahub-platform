import { describe, expect, it } from 'vitest'
import { liveFeed, sampleOf } from './live.ts'

const feed = (over: object) => ({
  nature: 'realtime' as const,
  mediaType: 'application/json',
  accessURL: 'https://feed.example/gtfs-rt',
  standard: { name: 'gtfs-rt' as const, entity: 'VehiclePosition' },
  ...over,
})

describe('liveFeed', () => {
  it('shows GTFS-RT as JSON and SIRI vehicle monitoring as XML', () => {
    expect(liveFeed(feed({}))).toEqual({
      url: 'https://feed.example/gtfs-rt',
      accept: 'application/json',
      format: 'json',
    })
    expect(
      liveFeed(
        feed({
          mediaType: 'text/xml; charset=utf-8',
          standard: { name: 'siri', entity: 'VM' },
        }),
      )?.format,
    ).toBe('xml')
  })

  it('leaves protobuf, other SIRI entities and non-realtime feeds out', () => {
    expect(
      liveFeed(feed({ mediaType: 'application/x-protobuf' })),
    ).toBeUndefined()
    expect(
      liveFeed(
        feed({
          mediaType: 'application/xml',
          standard: { name: 'siri', entity: 'ET' },
        }),
      ),
    ).toBeUndefined()
    expect(liveFeed(feed({ nature: 'static' }))).toBeUndefined()
  })
})

describe('sampleOf', () => {
  it('keeps the first entities of a GTFS-RT feed and counts all of them', () => {
    const entity = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
    }))
    const sample = sampleOf(
      JSON.stringify({ header: { version: '2' }, entity }),
      'json',
    )
    expect(sample.count).toBe(12)
    expect(sample.shown).toBe(3)
    expect(sample.truncated).toBe(true)
    expect(JSON.parse(sample.text).entity).toHaveLength(3)
  })

  it('shows a small feed whole', () => {
    const sample = sampleOf('{"header":{},"entity":[{"id":"1"}]}', 'json')
    expect(sample.truncated).toBe(false)
    expect(sample.count).toBe(1)
  })

  it('cuts a long XML payload and says so', () => {
    const sample = sampleOf(`<Siri>${'x'.repeat(20_000)}</Siri>`, 'xml')
    expect(sample.truncated).toBe(true)
    expect(sample.text.length).toBeLessThan(13_000)
  })

  it('refuses a payload that is not JSON', () => {
    expect(() => sampleOf('<html>', 'json')).toThrow()
  })
})
