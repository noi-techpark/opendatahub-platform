import { describe, expect, it } from 'vitest'
import {
  MAX_PAYLOAD_CHARS,
  chartProblem,
  decodePayload,
  pinKinds,
  pinLink,
  pinParams,
} from './index.ts'
import type { PinPayloads } from './index.ts'

const series = {
  distribution: 'parking-stations.bolzano.inventory',
  stationType: 'ParkingStation',
  station: '105',
  dataType: 'free',
}

const payload = (over: Record<string, unknown> = {}) => ({
  title: 'Free places',
  range: { preset: '3d' },
  series: [series],
  ...over,
})

describe('chartProblem', () => {
  it.each([
    ['a preset range', payload()],
    [
      'a window of two moments',
      payload({
        range: {
          from: '2026-11-24T10:00:00Z',
          to: '2026-11-25T10:00:00+01:00',
        },
      }),
    ],
    [
      'a window of two dates',
      payload({ range: { from: '2026-11-24', to: '2026-11-25' } }),
    ],
    ['no title', payload({ title: undefined })],
    [
      'a period of the series',
      payload({ series: [{ ...series, period: 600 }] }),
    ],
    [
      'several series',
      payload({ series: [series, { ...series, station: '106' }] }),
    ],
  ])('accepts %s', (_name, input) => {
    expect(chartProblem(input)).toBeUndefined()
  })

  it.each([
    ['not an object', 'x', { code: 'range-missing' }],
    ['no range', payload({ range: undefined }), { code: 'range-missing' }],
    [
      'a range that is a text',
      payload({ range: '3d' }),
      { code: 'range-missing' },
    ],
    ['an empty range', payload({ range: {} }), { code: 'range-form' }],
    [
      'a preset and a window',
      payload({
        range: { preset: '3d', from: '2026-11-24', to: '2026-11-25' },
      }),
      { code: 'range-form' },
    ],
    [
      'an unknown preset',
      payload({ range: { preset: '7d' } }),
      { code: 'range-preset' },
    ],
    [
      'a window with no end',
      payload({ range: { from: '2026-11-24' } }),
      { code: 'range-date', field: 'to' },
    ],
    [
      'a start that is no date',
      payload({ range: { from: 'yesterday', to: '2026-11-25' } }),
      { code: 'range-date', field: 'from' },
    ],
    [
      'a moment with no zone',
      payload({
        range: { from: '2026-11-24T10:00:00', to: '2026-11-25T10:00:00Z' },
      }),
      { code: 'range-date', field: 'from' },
    ],
    [
      'an end that is not a real date',
      payload({ range: { from: '2026-11-24', to: '2026-13-45' } }),
      { code: 'range-date', field: 'to' },
    ],
    [
      'an end before the start',
      payload({ range: { from: '2026-11-25', to: '2026-11-24' } }),
      { code: 'range-order' },
    ],
    ['no series', payload({ series: undefined }), { code: 'series-missing' }],
    [
      'an empty list of series',
      payload({ series: [] }),
      { code: 'series-missing' },
    ],
    ['a title that is no text', payload({ title: 3 }), { code: 'title' }],
    [
      'a series that is no object',
      payload({ series: [series, 'x'] }),
      { code: 'series-entry', index: 1, field: 'series' },
    ],
    [
      'a series with no station',
      payload({ series: [{ ...series, station: ' ' }] }),
      { code: 'series-entry', index: 0, field: 'station' },
    ],
    [
      'a series with no distribution',
      payload({ series: [{ ...series, distribution: undefined }] }),
      { code: 'series-entry', index: 0, field: 'distribution' },
    ],
    [
      'a period that is not a positive number',
      payload({ series: [{ ...series, period: '600' }] }),
      { code: 'series-entry', index: 0, field: 'period' },
    ],
  ])('names the problem of %s', (_name, input, expected) => {
    expect(chartProblem(input)).toEqual(expected)
  })
})

describe('the databrowser chart pin', () => {
  it('is on the allowlist and builds a link in the contract', () => {
    expect(pinKinds.databrowser).toContain('chart')
    const chart: PinPayloads['databrowser']['chart'] = payload() as never
    const link = pinLink(
      'https://console.opendatahub.com',
      'databrowser',
      'chart',
      chart,
    )!
    const params = pinParams(new URL(link))
    expect(params.get('tool')).toBe('databrowser')
    expect(params.get('kind')).toBe('chart')
    expect(decodePayload(params.get('payload')!)).toEqual(chart)
  })
})

describe('the size of a chart pin', () => {
  // Bicibox stations of South Tyrol: four-digit codes, the free places of one distribution.
  const bicibox = (count: number) =>
    payload({
      title: 'free',
      series: Array.from({ length: count }, (_, index) => ({
        distribution: 'bike-parking.sta.timeseries',
        stationType: 'BikeParking',
        station: String(1900 + index),
        dataType: 'free',
        period: 600,
      })),
    })

  it.each([30, 100, 300])(
    'keeps a chart of %i series under the limit',
    (count) => {
      const link = pinLink(
        'https://console.opendatahub.com',
        'databrowser',
        'chart',
        bicibox(count) as never,
      )
      expect(link).toBeDefined()
      expect(pinParams(new URL(link!)).get('payload')!.length).toBeLessThan(
        MAX_PAYLOAD_CHARS,
      )
    },
  )
})
