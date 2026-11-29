// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import {
  effectiveAggregation,
  instant,
  niceTicks,
  parseStations,
  periodRange,
  seriesUrl,
  stationsUrl,
  toSeries,
} from './data.ts'

const row = (scode: string, mvalidtime: string, mvalue: number) => ({
  scode,
  sname: scode.toUpperCase(),
  mvalidtime,
  mvalue,
})

describe('seriesUrl', () => {
  it('asks the flat representation for the stations and the period', () => {
    const { from, to } = periodRange('24h', new Date('2026-03-02T10:00:00Z'))
    expect(
      seriesUrl(
        'https://mobility.api.opendatahub.com/',
        'ParkingStation',
        'free',
        ['a', 'b'],
        from,
        to,
      ),
    ).toBe(
      'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/free/2026-03-01T10%3A00%3A00.000Z/2026-03-02T10%3A00%3A00.000Z?where=scode.in.(%22a%22,%22b%22)&select=scode,sname,mvalue,mvalidtime&limit=-1&timezone=UTC',
    )
  })

  it('quotes numeric station codes so the API does not cast them to integers', () => {
    const url = seriesUrl(
      'https://x',
      'ParkingStation',
      'free',
      ['105', '106'],
      new Date(0),
      new Date(1),
    )
    expect(url).toContain('where=scode.in.(%22105%22,%22106%22)&')
  })

  it('drops quotes, commas and backslashes from a code instead of letting it end the quoted value', () => {
    const url = seriesUrl(
      'https://x',
      'ParkingStation',
      'free',
      ['a",b\\'],
      new Date(0),
      new Date(1),
    )
    expect(url).toContain('where=scode.in.(%22ab%22)&')
  })

  it('encodes station codes that carry reserved characters', () => {
    const url = seriesUrl(
      'https://x',
      'ParkingStation',
      'free',
      ['a&b'],
      new Date(0),
      new Date(1),
    )
    expect(url).toContain('where=scode.in.(%22a%26b%22)')
  })
})

describe('effectiveAggregation', () => {
  it.each([
    ['24h', 'none', 'none'],
    ['3d', 'none', 'hour'],
    ['5d', 'none', 'hour'],
    ['5d', 'hour', 'hour'],
    ['5d', 'day', 'day'],
    ['24h', 'hour', 'hour'],
  ] as const)('%s with %s is %s', (period, aggregation, expected) => {
    expect(effectiveAggregation(period, aggregation)).toBe(expected)
  })
})

describe('periodRange', () => {
  it.each([
    ['24h', 1],
    ['3d', 3],
    ['5d', 5],
  ] as const)('%s spans %s days at most', (period, days) => {
    const now = new Date('2026-03-10T00:00:00Z')
    const { from, to } = periodRange(period, now)
    expect(to.getTime() - from.getTime()).toBe(days * 86_400_000)
  })
})

describe('instant', () => {
  it('reads the API timestamp format and leaves ISO ones alone', () => {
    expect(Date.parse(instant('2026-11-21 00:00:31.000+0000'))).toBe(
      Date.parse('2026-11-21T00:00:31Z'),
    )
    expect(Date.parse(instant('2026-11-21 02:00:00.000+0200'))).toBe(
      Date.parse('2026-11-21T00:00:00Z'),
    )
    expect(instant('2026-03-02T10:30:00Z')).toBe('2026-03-02T10:30:00Z')
  })
})

describe('toSeries', () => {
  const rows = [
    row('a', '2026-03-02T10:30:00Z', 4),
    row('a', '2026-03-02T10:00:00Z', 2),
    row('a', '2026-03-02T11:15:00Z', 10),
    row('b', '2026-03-02T10:10:00Z', 1),
    row('b', 'broken', 5),
  ]

  it('keeps raw values sorted per station and skips broken rows', () => {
    const series = toSeries(rows, 'none', 'mean')
    expect(series.map((s) => s.id)).toEqual(['a', 'b'])
    expect(series[0]!.points.map((p) => p.v)).toEqual([2, 4, 10])
    expect(series[1]!.points).toHaveLength(1)
  })

  it('reads timestamps as the API writes them', () => {
    const [series] = toSeries(
      [row('a', '2026-11-21 00:00:31.000+0000', 7)],
      'none',
      'mean',
    )
    expect(series!.points).toEqual([
      { t: Date.parse('2026-11-21T00:00:31Z'), v: 7 },
    ])
  })

  it('groups by hour with the chosen statistic', () => {
    expect(toSeries(rows, 'hour', 'mean')[0]!.points.map((p) => p.v)).toEqual([
      3, 10,
    ])
    expect(toSeries(rows, 'hour', 'max')[0]!.points.map((p) => p.v)).toEqual([
      4, 10,
    ])
    expect(toSeries(rows, 'hour', 'sum')[0]!.points.map((p) => p.v)).toEqual([
      6, 10,
    ])
  })

  it('starts a weekly group on Monday', () => {
    const [series] = toSeries(
      [
        row('a', '2026-03-04T12:00:00Z', 1),
        row('a', '2026-03-06T12:00:00Z', 3),
      ],
      'week',
      'mean',
    )
    expect(series!.points).toEqual([
      { t: Date.parse('2026-03-02T00:00:00Z'), v: 2 },
    ])
  })
})

describe('niceTicks', () => {
  it('rounds to 1, 2 or 5 steps covering the range', () => {
    expect(niceTicks(0, 100)).toEqual([0, 25, 50, 75, 100])
    expect(niceTicks(0, 9)).toEqual([0, 2.5, 5, 7.5])
    expect(niceTicks(3, 3)).toEqual([3])
  })
})

describe('stationsUrl', () => {
  it('lists active stations of a type', () => {
    expect(stationsUrl('https://m.example/', 'ParkingStation')).toBe(
      'https://m.example/v2/flat/ParkingStation?select=scode,sname&where=sactive.eq.true&distinct=true&limit=20',
    )
  })

  it('filters by name with the text escaped and kept from ending the condition', () => {
    const url = stationsUrl(
      'https://m',
      'ParkingStation',
      ' Bolzano (centro), "x" ',
      5,
    )
    expect(url).toContain(
      'where=sactive.eq.true,sname.ire.Bolzano%20%5C(centro%5C)%20x',
    )
    expect(url).toContain('&limit=5')
  })

  it('bounds the limit', () => {
    expect(stationsUrl('https://m', 'T', '', 9999)).toContain('limit=200')
    expect(stationsUrl('https://m', 'T', '', -3)).toContain('limit=1')
  })
})

describe('parseStations', () => {
  it('reads the stations of an answer, once each, with the code as name when none is given', () => {
    expect(
      parseStations({
        data: [
          { scode: '105', sname: 'P05 - Laurin' },
          { scode: '105', sname: 'dup' },
          { scode: 106 },
        ],
      }),
    ).toEqual([
      { scode: '105', sname: 'P05 - Laurin' },
      { scode: '106', sname: '106' },
    ])
  })

  it.each([
    null,
    undefined,
    'x',
    3,
    {},
    { data: 'x' },
    { data: [null, 4, {}, { sname: 'no code' }] },
  ])('gives none for %j', (input) => {
    expect(parseStations(input)).toEqual([])
  })
})
