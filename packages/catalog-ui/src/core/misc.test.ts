import { describe, expect, it } from 'vitest'
import {
  accessOf,
  isArchived,
  mediaLabel,
  sortDistributions,
} from './distributions.ts'
import { ApiError, isNotFound, result, retryRead } from './errors.ts'
import {
  coverageYears,
  formatBytes,
  formatDate,
  formatDateRange,
  formatFactValue,
  formatNumber,
  formatPeriod,
  shortHash,
} from './format.ts'
import { elapsed, reachability } from './reachability.ts'
import { humanize, labelIn, localized } from './text.ts'
import { validBbox } from './geo.ts'
import { liveFeed } from './live.ts'
import { accessRequestFor } from './providers.ts'
import { accessRequestUrl, httpUrl } from './url.ts'
import { accessPath, toolApplies, toolsFor, toolUrl } from './tools.ts'

describe('text', () => {
  const detail = {
    en: { title: 'Parking', description: 'Cars' },
    de: { title: 'Parken' },
  }

  it('uses the chosen language and falls back to English', () => {
    expect(localized(detail, 'de')).toEqual({
      title: 'Parken',
      description: '',
      lang: 'de',
    })
    expect(localized(detail, 'it')).toEqual({
      title: 'Parking',
      description: 'Cars',
      lang: 'en',
    })
    expect(labelIn({ en: 'a' }, 'de')).toBe('a')
  })

  it('reads a tag slug as words', () => {
    expect(humanize('winter-sports')).toBe('Winter sports')
  })
})

describe('format', () => {
  it('writes a measurement period in the largest units it fills', () => {
    expect(formatPeriod(30)).toBe('30 s')
    expect(formatPeriod(300)).toBe('5 min')
    expect(formatPeriod(3600)).toBe('1 h')
    expect(formatPeriod(5400)).toBe('1 h 30 min')
    expect(formatPeriod(90)).toBe('1 min 30 s')
    expect(formatPeriod(3599)).toBe('59 min 59 s')
    expect(formatPeriod(7199)).toBe('1 h 59 min 59 s')
    expect(formatPeriod(3601)).toBe('1 h 1 s')
  })

  it('writes dates and numbers in the language of the page', () => {
    expect(formatDate('2025-03-04T10:00:00Z', 'en')).toBe('4 Mar 2025')
    expect(formatDate('2025-03-04T10:00:00Z', 'de')).toContain('2025')
    expect(formatNumber(12345, 'en')).toBe('12,345')
    expect(formatNumber(12345, 'de')).toBe('12.345')
    expect(formatDate(undefined)).toBe('')
    expect(formatDate('not a date')).toBe('not a date')
  })

  it('sizes in decimal units', () => {
    expect(formatBytes(950)).toBe('950 B')
    expect(formatBytes(1_500_000)).toBe('1.5 MB')
    expect(formatBytes(250_000_000)).toBe('250 MB')
  })

  it('writes a fact by its kind', () => {
    expect(formatFactValue(1200, 'kB')).toBe('1,200 kB')
    expect(formatFactValue(5, '1')).toBe('5')
    expect(formatFactValue(['a', 'b'])).toBe('a, b')
    expect(formatDateRange({ from: '2020-01-01', to: '2021-01-01' })).toBe(
      '1 Jan 2020 – 1 Jan 2021',
    )
  })

  it('gives the years of a coverage and none for a missing end', () => {
    expect(coverageYears({ start: '2019-05-01T00:00:00Z' })).toEqual({
      from: 2019,
      to: undefined,
    })
    expect(coverageYears(undefined)).toEqual({ from: undefined, to: undefined })
  })

  it('shortens a checksum', () => {
    expect(shortHash('sha256:0123456789abcdef0123')).toBe('0123456789ab…')
  })
})

describe('distributions', () => {
  const summary = (
    id: string,
    nature: 'static' | 'realtime' | 'archive',
    title: string,
  ) =>
    ({ id, nature, title: { en: title } }) as Parameters<
      typeof sortDistributions
    >[0][number]

  it('puts inventories before latest values before archives', () => {
    const sorted = sortDistributions(
      [
        summary('c', 'archive', 'A'),
        summary('b', 'realtime', 'A'),
        summary('a', 'static', 'Z'),
      ],
      'en',
    )
    expect(sorted.map((item) => item.id)).toEqual(['a', 'b', 'c'])
  })

  it('tells all, some or no closed distributions, leaving the retired ones out', () => {
    const d = (
      closed: boolean,
      lifecycle: 'supported' | 'retired' = 'supported',
    ) => ({ closed, lifecycle })
    expect(accessOf([d(false), d(true, 'retired')])).toBe('open')
    expect(accessOf([d(false), d(true)])).toBe('partly-closed')
    expect(accessOf([d(true), d(true)])).toBe('closed')
    expect(accessOf([d(true, 'retired')])).toBeUndefined()
    expect(accessOf([])).toBeUndefined()
  })

  it('names a media type by its subtype', () => {
    expect(mediaLabel('application/json')).toBe('JSON')
    expect(mediaLabel('application/x-protobuf')).toBe('PROTOBUF')
    expect(mediaLabel('application/zip')).toBe('ZIP')
    expect(mediaLabel('application/geo+json; charset=utf-8')).toBe('GEO')
    expect(mediaLabel('text/xml')).toBe('XML')
    expect(mediaLabel('nonsense')).toBe('NONSENSE')
  })

  it('calls the retired lifecycle archived, whatever the nature', () => {
    expect(isArchived({ lifecycle: 'retired' })).toBe(true)
    expect(isArchived({ lifecycle: 'supported' })).toBe(false)
  })
})

describe('reachability', () => {
  const probe = { at: '2026-01-01T10:00:00Z', latencyMs: 120 }

  it('is unknown without a probe', () => {
    expect(reachability('reachable', undefined)).toEqual({ health: 'unknown' })
    expect(reachability('unknown', probe)).toEqual({ health: 'unknown' })
  })

  it('carries the latency of a reachable source', () => {
    expect(reachability('reachable', probe)).toEqual({
      health: 'reachable',
      latencyMs: 120,
      checkedAt: probe.at,
    })
  })

  it('names the cause and the start of an outage', () => {
    expect(
      reachability(
        'unreachable',
        { ...probe, statusCode: 503 },
        '2026-01-01T09:00:00Z',
      ),
    ).toMatchObject({
      cause: { statusCode: 503 },
      unreachableSince: '2026-01-01T09:00:00Z',
    })
    expect(
      reachability('unreachable', { ...probe, error: 'timeout' }).cause,
    ).toEqual({ error: 'timeout' })
  })

  it('counts the time since a check in the largest whole unit', () => {
    const now = Date.parse('2026-01-02T10:00:00Z')
    expect(elapsed('2026-01-02T09:59:30Z', now)).toEqual({
      unit: 'now',
      amount: 0,
    })
    expect(elapsed('2026-01-02T09:30:00Z', now)).toEqual({
      unit: 'minutes',
      amount: 30,
    })
    expect(elapsed('2026-01-02T05:00:00Z', now)).toEqual({
      unit: 'hours',
      amount: 5,
    })
    expect(elapsed('2025-12-30T10:00:00Z', now)).toEqual({
      unit: 'days',
      amount: 3,
    })
  })
})

describe('tools', () => {
  const distribution = {
    id: 'parking.bolzano.inventory',
    datasetId: 'parking',
    accessURL: 'https://api.example/v1/parking?x=1',
    standard: { name: 'opendatahub-content' as const },
    nature: 'static' as const,
  }

  it('encodes every placeholder except the access path', () => {
    expect(
      toolUrl(
        'https://browser/{datasetId}/{distributionId}?u={accessURL}&p={accessPath}',
        distribution,
      ),
    ).toBe(
      'https://browser/parking/parking.bolzano.inventory?u=https%3A%2F%2Fapi.example%2Fv1%2Fparking%3Fx%3D1&p=v1/parking?x=1',
    )
    expect(accessPath('not a url')).toBe('')
  })

  it('treats an empty list as every value', () => {
    const any = { appliesTo: { standards: [], natures: [] } }
    const gtfs = { appliesTo: { standards: ['gtfs' as const], natures: [] } }
    expect(toolApplies(any, distribution)).toBe(true)
    expect(toolApplies(gtfs, distribution)).toBe(false)
  })

  it('opens only the listed entities, compared exactly', () => {
    const analytics = {
      appliesTo: {
        standards: [],
        natures: [],
        entities: ['ParkingStation', 'Trafficstation'],
      },
    }
    const of = (entity?: string) => ({
      ...distribution,
      standard: { name: 'opendatahub-timeseries' as const, entity },
    })
    expect(toolApplies(analytics, of('ParkingStation'))).toBe(true)
    expect(toolApplies(analytics, of('Flight'))).toBe(false)
    expect(toolApplies(analytics, of('TrafficStation'))).toBe(false)
    expect(toolApplies(analytics, of())).toBe(false)
    const empty = { appliesTo: { standards: [], natures: [], entities: [] } }
    expect(toolApplies(empty, of())).toBe(true)
  })

  it('links the tools that apply', () => {
    const tool = {
      id: 't',
      urlTemplate: 'https://t/{distributionId}',
      appliesTo: { standards: [], natures: [] },
    } as unknown as Parameters<typeof toolsFor>[0][number]
    expect(toolsFor([tool], distribution)[0]?.href).toBe(
      'https://t/parking.bolzano.inventory',
    )
  })
})

describe('errors', () => {
  const response = (status: number) => new Response(null, { status })

  it('returns the data of a good answer and throws the problem of a bad one', () => {
    expect(result({ data: 3, response: response(200) })).toBe(3)
    expect(() =>
      result({
        error: {
          detail: 'nope',
          type: 'https://opendatahub.com/problems/not-found',
        },
        response: response(404),
      }),
    ).toThrow(ApiError)
    try {
      result({ error: { title: 'Gone' }, response: response(410) })
    } catch (error) {
      expect((error as ApiError).message).toBe('Gone')
    }
  })

  it('reads a missing resource as not found', () => {
    expect(isNotFound(new ApiError(404, 'x'))).toBe(true)
    expect(isNotFound(new ApiError(500, 'x'))).toBe(false)
    expect(isNotFound(new Error('x'))).toBe(false)
  })

  it('tries a read again after a server error, not after a client error', () => {
    expect(retryRead(0, new ApiError(503, 'x'))).toBe(true)
    expect(retryRead(2, new ApiError(503, 'x'))).toBe(false)
    expect(retryRead(0, new ApiError(404, 'x'))).toBe(false)
    expect(retryRead(0, new TypeError('network'))).toBe(true)
  })
})

describe('validBbox', () => {
  it('accepts a box inside the world and refuses a reversed or wrong one', () => {
    expect(validBbox([10, 45, 12, 47])).toBe(true)
    expect(validBbox([12, 45, 10, 47])).toBe(false)
    expect(validBbox([10, 45, 12])).toBe(false)
    expect(validBbox([10, 45, 200, 47])).toBe(false)
    expect(validBbox([10, 45, Number.NaN, 47])).toBe(false)
    expect(validBbox(undefined)).toBe(false)
  })
})

describe('httpUrl and accessRequestUrl', () => {
  it('lets through http and https only, and a mail address for a request for access', () => {
    expect(httpUrl('https://a.example/x')).toBe('https://a.example/x')
    expect(httpUrl('http://a.example')).toBe('http://a.example')
    for (const value of [
      'javascript:alert(1)',
      'data:text/html,x',
      'mailto:a@b.c',
      'file:///x',
      '/relative',
      'a.example',
      '',
      undefined,
      null,
    ]) {
      expect(httpUrl(value), String(value)).toBeUndefined()
    }
    expect(accessRequestUrl('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(accessRequestUrl('https://a.example/ask')).toBe(
      'https://a.example/ask',
    )
    expect(accessRequestUrl('javascript:alert(1)')).toBeUndefined()
  })

  it('leaves out a tool whose link is not http(s), and a feed or request that is not', () => {
    const distribution = {
      id: 'a.b',
      datasetId: 'a',
      accessURL: 'javascript:alert(1)',
      standard: { name: 'gtfs-rt' as const, entity: 'VehiclePosition' },
      mediaType: 'application/json',
      nature: 'realtime' as const,
    }
    const tool = (urlTemplate: string) =>
      ({
        id: urlTemplate,
        urlTemplate,
        appliesTo: { standards: [], natures: [] },
      }) as unknown as Parameters<typeof toolsFor>[0][number]
    expect(
      toolsFor(
        [
          tool('https://t/{distributionId}'),
          tool('javascript:alert({datasetId})'),
          tool('{accessURL}'),
        ],
        distribution,
      ).map((entry) => entry.href),
    ).toEqual(['https://t/a.b'])
    expect(liveFeed(distribution)).toBeUndefined()
    expect(
      accessRequestFor({ closed: true, accessRequest: 'javascript:alert(1)' }),
    ).toBeUndefined()
  })
})
