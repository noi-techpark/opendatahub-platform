// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import {
  aggregationFor,
  effectiveAggregation,
  groupsOf,
  instant,
  parseStations,
  periodRange,
  rangeOf,
  selectionsOf,
  seriesUrl,
  stationsUrl,
  toLines,
} from './data.ts'
import type { Group, Measurement, Selection } from './data.ts'

const row = (
  scode: string,
  mvalidtime: string,
  mvalue: number,
): Measurement => ({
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
      'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/free/2026-03-01T10%3A00%3A00.000Z/2026-03-02T10%3A00%3A00.000Z?where=scode.in.(%22a%22,%22b%22)&select=scode,sname,mvalue,mvalidtime,mperiod,tunit&limit=-1&timezone=UTC',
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

describe('toLines', () => {
  const group: Group = {
    stationType: 'ParkingStation',
    dataType: 'free',
    stations: ['a', 'b'],
  }
  const selection = (station: string, over: Partial<Selection> = {}) => ({
    stationType: 'ParkingStation',
    dataType: 'free',
    station,
    ...over,
  })
  const selections = [selection('a'), selection('b')]
  const rows = [
    row('a', '2026-03-02T10:30:00Z', 4),
    row('a', '2026-03-02T10:00:00Z', 2),
    row('a', '2026-03-02T11:15:00Z', 10),
    row('b', '2026-03-02T10:10:00Z', 1),
    row('b', 'broken', 5),
  ]
  const values = (index: number, aggregation: 'none' | 'hour', stat = 'mean') =>
    toLines(rows, group, selections, aggregation, stat as 'mean')[
      index
    ]!.points.map((p) => p.value)

  it('keeps raw values sorted per station and skips broken rows', () => {
    const lines = toLines(rows, group, selections, 'none', 'mean')
    expect(lines.map((line) => line.key)).toEqual([
      'ParkingStation/free/a',
      'ParkingStation/free/b',
    ])
    expect(values(0, 'none')).toEqual([2, 4, 10])
    expect(lines[1]!.points).toHaveLength(1)
  })

  it('names a line by its measurement and its station, with the station code that tells two of one name apart, and carries the unit and the period the API gives', () => {
    const [line] = toLines(
      [{ ...row('a', '2026-03-02T10:00:00Z', 2), mperiod: 300, tunit: '%' }],
      group,
      [selection('a')],
      'none',
      'mean',
    )
    expect(line).toMatchObject({
      kind: 'number',
      label: 'free',
      detail: 'A',
      code: 'a',
      unit: '%',
      period: 300,
    })
  })

  it('takes the period of the selection over the one of the API, and a default over neither', () => {
    const one = [row('a', '2026-03-02T10:00:00Z', 2)]
    const period = (over: Partial<Selection>, data = one) =>
      toLines(data, group, [selection('a', over)], 'none', 'mean')[0]!.period
    expect(period({})).toBe(600)
    expect(period({ period: 60 })).toBe(60)
    expect(period({ period: 60 }, [{ ...one[0]!, mperiod: 300 }])).toBe(60)
    expect(period({}, [{ ...one[0]!, mperiod: 300 }])).toBe(300)
  })

  it('draws the lines in the order of the selections, and none for a station without values', () => {
    const lines = toLines(
      rows,
      group,
      [selection('b'), selection('c'), selection('a')],
      'none',
      'mean',
    )
    expect(lines.map((line) => line.detail)).toEqual(['B', 'A'])
  })

  it('reads timestamps as the API writes them', () => {
    const [line] = toLines(
      [row('a', '2026-11-21 00:00:31.000+0000', 7)],
      group,
      [selection('a')],
      'none',
      'mean',
    )
    expect(line!.points).toEqual([
      { t: Date.parse('2026-11-21T00:00:31Z'), value: 7 },
    ])
  })

  it('groups by hour with the chosen statistic, a step apart as long as the group', () => {
    expect(values(0, 'hour', 'mean')).toEqual([3, 10])
    expect(values(0, 'hour', 'max')).toEqual([4, 10])
    expect(values(0, 'hour', 'sum')).toEqual([6, 10])
    expect(toLines(rows, group, selections, 'hour', 'mean')[0]!.period).toBe(
      3600,
    )
  })

  it('starts a weekly group on Monday', () => {
    const [line] = toLines(
      [
        row('a', '2026-03-04T12:00:00Z', 1),
        row('a', '2026-03-06T12:00:00Z', 3),
      ],
      group,
      [selection('a')],
      'week',
      'mean',
    )
    expect(line!.points).toEqual([
      { t: Date.parse('2026-03-02T00:00:00Z'), value: 2 },
    ])
  })
})

describe('selectionsOf', () => {
  it('is the one measurement for the stations when there are no series', () => {
    expect(
      selectionsOf({
        stationType: 'ParkingStation',
        dataType: 'free',
        stations: ['105', ' 106 ', ''],
        series: [],
      }),
    ).toEqual([
      { station: '105', stationType: 'ParkingStation', dataType: 'free' },
      { station: '106', stationType: 'ParkingStation', dataType: 'free' },
    ])
  })

  it('is the series of a pin when it has some, and drops one that names no station, type or measurement', () => {
    expect(
      selectionsOf({
        stationType: 'ParkingStation',
        dataType: 'free',
        stations: ['105'],
        series: [
          {
            dataset: 'meteo.stations',
            stationType: 'MeteoStation',
            station: 'S1',
            dataType: 'air-temperature',
            period: 600,
          },
          { stationType: 'MeteoStation', station: '', dataType: 'x' },
          { stationType: '', station: 'S2', dataType: 'x' },
          { stationType: 'T', station: 'S3', dataType: '', period: 0 },
          null,
          'not a series',
        ],
      }),
    ).toEqual([
      {
        stationType: 'MeteoStation',
        station: 'S1',
        dataType: 'air-temperature',
        dataset: 'meteo.stations',
        period: 600,
      },
    ])
  })
})

describe('groupsOf', () => {
  it('asks once for each measurement of a station type, for all its stations', () => {
    const selection = (
      stationType: string,
      dataType: string,
      station: string,
    ) => ({
      stationType,
      dataType,
      station,
    })
    expect(
      groupsOf([
        selection('Parking', 'free', 'a'),
        selection('Meteo', 'temp', 'm'),
        selection('Parking', 'free', 'b'),
        selection('Parking', 'free', 'a'),
        selection('Parking', 'occupied', 'a'),
      ]),
    ).toEqual([
      { stationType: 'Parking', dataType: 'free', stations: ['a', 'b'] },
      { stationType: 'Meteo', dataType: 'temp', stations: ['m'] },
      { stationType: 'Parking', dataType: 'occupied', stations: ['a'] },
    ])
  })
})

describe('rangeOf', () => {
  const now = new Date('2026-03-10T12:00:00Z')

  it('is the last period up to now without a window', () => {
    const range = rangeOf({ period: '24h', from: '', to: '' }, now)
    expect(range.absolute).toBe(false)
    expect(range.to).toEqual(now)
    expect(range.to.getTime() - range.from.getTime()).toBe(86_400_000)
  })

  it('is the window of a pin when both ends are valid, in order and within the five days the API gives', () => {
    const range = rangeOf(
      {
        period: '3d',
        from: '2026-03-01T00:00:00Z',
        to: '2026-03-03T12:00:00Z',
      },
      now,
    )
    expect(range).toEqual({
      from: new Date('2026-03-01T00:00:00Z'),
      to: new Date('2026-03-03T12:00:00Z'),
      absolute: true,
    })
  })

  it.each([
    ['one end only', { from: '2026-03-01T00:00:00Z', to: '' }],
    [
      'ends in the wrong order',
      { from: '2026-03-03T00:00:00Z', to: '2026-03-01T00:00:00Z' },
    ],
    ['ends that are no dates', { from: 'yesterday', to: 'today' }],
    [
      'more than five days',
      { from: '2026-03-01T00:00:00Z', to: '2026-03-07T00:00:00Z' },
    ],
  ])('falls back to the period for %s', (_name, window) => {
    expect(rangeOf({ period: '3d', ...window }, now).absolute).toBe(false)
  })
})

describe('aggregationFor', () => {
  it('groups raw values by the hour beyond a day, as it does for the periods', () => {
    const range = (hours: number) => ({
      from: new Date(0),
      to: new Date(hours * 3_600_000),
    })
    expect(aggregationFor(range(24), 'none')).toBe('none')
    expect(aggregationFor(range(30), 'none')).toBe('hour')
    expect(aggregationFor(range(30), 'day')).toBe('day')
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
