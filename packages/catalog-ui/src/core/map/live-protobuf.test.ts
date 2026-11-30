import { describe, expect, it } from 'vitest'
import { gtfsProtobufSample } from '../../../test/samples.ts'
import { FeedError } from '../feed.ts'
import { decodeGtfsRtProtobuf } from './live-protobuf.ts'

/** Field `field` of wire type `wire` holding `payload` (already encoded). */
const field = (number: number, wire: number, payload: number[]) => [
  (number << 3) | wire,
  ...payload,
]
const delimited = (number: number, payload: number[]) =>
  field(number, 2, [payload.length, ...payload])

describe('decodeGtfsRtProtobuf', () => {
  it('reads one feature per vehicle, with the fields the JSON form gives', () => {
    const features = decodeGtfsRtProtobuf(gtfsProtobufSample())
    expect(features).toHaveLength(3)
    expect(features[0]).toMatchObject({
      id: '3101',
      title: '263',
      geometry: { type: 'Point' },
      properties: {
        id: '3101',
        route_id: '84-263-26a-3',
        trip_id: '57.T1.84-263-26a-3.3.H',
        current_status: 'IN_TRANSIT_TO',
        stop_id: 'it:22021:103:0:28',
        timestamp: 1796069373,
      },
    })
    const [longitude, latitude] = (
      features[0]!.geometry as { coordinates: [number, number] }
    ).coordinates
    expect(longitude).toBeCloseTo(10.7726, 3)
    expect(latitude).toBeCloseTo(46.6269, 3)
  })

  it('skips fields it does not know, of every wire type, at any level', () => {
    const entity = delimited(2, [
      ...delimited(1, [0x78]),
      ...field(9, 0, [0x96, 0x01]),
      ...field(10, 1, [1, 2, 3, 4, 5, 6, 7, 8]),
      ...field(11, 5, [1, 2, 3, 4]),
      ...delimited(12, [1, 2, 3]),
    ])
    const header = delimited(1, [...delimited(1, [0x32])])
    expect(
      decodeGtfsRtProtobuf(Uint8Array.from([...header, ...entity])),
    ).toEqual([])
  })

  it('has no vehicles for a feed with none', () => {
    const header = Uint8Array.of(0x0a, 0x05, 0x0a, 0x03, 0x32, 0x2e, 0x30)
    expect(decodeGtfsRtProtobuf(header)).toEqual([])
  })

  it.each([
    ['a text answer', new TextEncoder().encode('<html>not a feed</html>')],
    ['a message cut short', gtfsProtobufSample().slice(0, 60)],
    ['nothing', new Uint8Array()],
  ])('is a format error for %s', (_, bytes) => {
    expect(() => decodeGtfsRtProtobuf(bytes)).toThrow(FeedError)
  })
})
