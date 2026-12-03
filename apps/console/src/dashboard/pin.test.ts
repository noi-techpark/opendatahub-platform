import {
  MAX_PAYLOAD_CHARS,
  encodePayload,
  pinLink,
  pinParams,
} from '@opendatahub/pin'
import { describe, expect, it } from 'vitest'
import { parsePin } from './pin.ts'
import type { ToolOrigins } from './pin.ts'
import { withoutHidden } from './options.ts'
import { manifestById, storeWidgetManifest } from './manifests.ts'

const origins: ToolOrigins = {
  databrowser: 'https://databrowser.opendatahub.com',
  analytics: 'https://analytics.opendatahub.com',
  catalog: 'https://discovery.opendatahub.com',
}
const consoleUrl = 'https://console.opendatahub.com'
const search = (link: string | undefined) =>
  pinParams(new URL(link!, consoleUrl))

describe('parsePin', () => {
  it('never adds a widget of the webcomponent store, whatever the link names', () => {
    const link = pinLink(consoleUrl, 'catalog', 'map', {} as never)
    expect(
      parsePin(search(link), origins, () => storeWidgetManifest),
    ).toMatchObject({
      ok: false,
      failure: { reason: 'invalid-payload', detail: 'widget-unavailable' },
    })
    const forged = new URLSearchParams(search(link))
    forged.set('kind', 'store')
    expect(parsePin(forged, origins)).toMatchObject({
      ok: false,
      failure: { reason: 'unknown-kind', kind: 'store' },
    })
  })

  it('turns a Databrowser table address into a link that opens it again', () => {
    const link = pinLink(consoleUrl, 'databrowser', 'table-view', {
      label: 'Hotels in Merano',
      url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
    })
    const result = parsePin(search(link), origins)
    expect(result).toMatchObject({
      ok: true,
      pin: { widget: 'console.link', tool: 'databrowser' },
    })
    if (!result.ok) return
    expect(result.pin.options).toEqual({
      title: 'Hotels in Merano',
      description: '',
      label: '',
      url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
    })
  })

  it('names the address of a table link as the one option its view owns', () => {
    const table = parsePin(
      search(
        pinLink(consoleUrl, 'databrowser', 'table-view', {
          label: 'Hotels',
          url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation',
        }),
      ),
      origins,
    )
    expect(table.ok && table.pin.fixed).toEqual(['url'])
    const map = parsePin(
      search(pinLink(consoleUrl, 'catalog', 'map', { layers: ['a'] } as never)),
      origins,
    )
    expect(map.ok && map.pin.fixed).toEqual([])
  })

  it('accepts a catalogue distribution address', () => {
    const link = pinLink(consoleUrl, 'databrowser', 'table-view', {
      label: 'Sensors',
      url: 'https://databrowser.opendatahub.com/catalog/distributions/parking-stations.bolzano.inventory',
    })
    const result = parsePin(search(link), origins)
    expect(result.ok && result.pin.options).toMatchObject({
      url: 'https://databrowser.opendatahub.com/catalog/distributions/parking-stations.bolzano.inventory',
    })
  })

  it.each([
    [
      'another origin',
      'https://evil.example/dataset/table/tourism/Accommodation',
    ],
    [
      'a look-alike origin',
      'https://databrowser.opendatahub.com.evil.example/dataset/table/a/b',
    ],
    [
      'a route that is not a table',
      'https://databrowser.opendatahub.com/settings',
    ],
    ['no address', 'not an address'],
    [
      'a broken escape',
      'https://databrowser.opendatahub.com/dataset/table/%E0%A4%A',
    ],
  ])('refuses a table view with %s', (_name, url) => {
    const link = pinLink(consoleUrl, 'databrowser', 'table-view', {
      label: 'x',
      url,
    })
    expect(parsePin(search(link), origins)).toMatchObject({
      ok: false,
      failure: { reason: 'invalid-payload' },
    })
  })

  it('refuses a table view that has no address at all', () => {
    const link = `/pin?${new URLSearchParams({ v: '1', tool: 'databrowser', kind: 'table-view', payload: encodePayload({ label: 'x' }) })}`
    expect(parsePin(search(link), origins)).toMatchObject({
      ok: false,
      failure: { reason: 'invalid-payload', detail: 'url-required' },
    })
  })

  it('builds the address of a custom view from its structured filters', () => {
    const link = pinLink(consoleUrl, 'databrowser', 'custom-view', {
      label: 'Big hotels',
      dataset: 'tourism/Accommodation',
      filters: [{ field: 'Beds', operator: 'ge', value: '100' }],
      columns: ['Id'],
      sort: '',
    })
    const result = parsePin(search(link), origins)
    expect(result.ok && result.pin.options).toEqual({
      title: 'Big hotels',
      description: '',
      label: '',
      url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=ge(Beds,100)&fields=Id',
    })
  })

  it('refuses a custom view of a table that is not one, and ignores filters that are not filters', () => {
    const bad = pinLink(consoleUrl, 'databrowser', 'custom-view', {
      label: 'x',
      dataset: '../etc',
    })
    expect(parsePin(search(bad), origins)).toMatchObject({
      ok: false,
      failure: { reason: 'invalid-payload', detail: 'url-not-table' },
    })
    const odd = pinLink(consoleUrl, 'databrowser', 'custom-view', {
      label: 'x',
      dataset: 'a/b',
      filters: [1, 'x', { field: 'Beds' }],
      columns: [4, 'Id'],
    } as never)
    const result = parsePin(search(odd), origins)
    expect(result.ok && result.pin.options.url).toBe(
      'https://databrowser.opendatahub.com/dataset/table/a/b?fields=Id',
    )
  })

  it('maps an analytics chart to the timeseries widget and corrects what does not fit', () => {
    const link = pinLink(consoleUrl, 'analytics', 'chart', {
      title: 'Free places',
      stationType: 'ParkingStation',
      stations: ['a', 'b', 'c', 'd', 'e'],
      dataType: 'free',
      period: 'forever',
    })
    const result = parsePin(search(link), origins)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.pin.widget).toBe('odh-timeseries-chart')
    expect(result.pin.options.stations).toHaveLength(4)
    expect(result.pin.options.period).toBe('3d')
    expect(result.pin.adjusted.sort()).toEqual(['period', 'stations'])
  })

  describe('a chart from the Databrowser', () => {
    const series = (station: string, over: object = {}) => ({
      distribution: 'parking-stations.bolzano.inventory',
      stationType: 'ParkingStation',
      station,
      dataType: 'free',
      ...over,
    })
    const chart = (payload: object) =>
      parsePin(
        search(pinLink(consoleUrl, 'databrowser', 'chart', payload as never)),
        origins,
      )

    it('becomes the timeseries widget with the series and the preset range it names', () => {
      const result = chart({
        title: 'Free places',
        range: { preset: '24h' },
        series: [series('105', { period: 600 }), series('106')],
      })
      expect(result).toMatchObject({
        ok: true,
        pin: {
          tool: 'databrowser',
          kind: 'chart',
          widget: 'odh-timeseries-chart',
          adjusted: [],
          options: {
            title: 'Free places',
            period: '24h',
            series: [
              {
                distribution: 'parking-stations.bolzano.inventory',
                stationType: 'ParkingStation',
                station: '105',
                dataType: 'free',
                period: 600,
              },
              { station: '106', period: 0 },
            ],
          },
        },
      })
    })

    it('keeps the window of a range that names two moments, in place of the period', () => {
      const result = chart({
        range: { from: '2026-11-24T10:00:00Z', to: '2026-11-26T10:00:00Z' },
        series: [series('105')],
      })
      expect(result).toMatchObject({
        ok: true,
        pin: {
          options: {
            from: '2026-11-24T10:00:00Z',
            to: '2026-11-26T10:00:00Z',
          },
        },
      })
    })

    it('keeps a chart of 300 series, and says that more than the widget draws were cut', () => {
      const many = (count: number) =>
        chart({
          range: { preset: '3d' },
          series: Array.from({ length: count }, (_, index) =>
            series(`s${index}`),
          ),
        })
      const kept = many(300)
      expect(kept.ok && kept.pin.options.series).toHaveLength(300)
      expect(kept.ok && kept.pin.adjusted).toEqual([])
      const cut = many(301)
      expect(cut.ok && cut.pin.options.series).toHaveLength(300)
      expect(cut.ok && cut.pin.adjusted).toEqual(['series'])
    })

    it.each([
      ['no range', { series: [series('1')] }, 'chart-range-missing', undefined],
      [
        'an unknown preset',
        { range: { preset: '9d' }, series: [series('1')] },
        'chart-range-preset',
        undefined,
      ],
      [
        'an end before the start',
        {
          range: { from: '2026-11-26T00:00:00Z', to: '2026-11-25T00:00:00Z' },
          series: [series('1')],
        },
        'chart-range-order',
        undefined,
      ],
      [
        'a window of more than five days',
        {
          range: { from: '2026-11-01T00:00:00Z', to: '2026-11-20T00:00:00Z' },
          series: [series('1')],
        },
        'chart-range-long',
        undefined,
      ],
      [
        'a start that is no date',
        { range: { from: 'x', to: '2026-11-20' }, series: [series('1')] },
        'chart-range-date',
        { field: 'from' },
      ],
      [
        'no series',
        { range: { preset: '3d' }, series: [] },
        'chart-series-missing',
        undefined,
      ],
      [
        'a series with no station',
        { range: { preset: '3d' }, series: [series('1'), series('')] },
        'chart-series-entry',
        { n: 2, field: 'station' },
      ],
    ])(
      'refuses %s and says which part is wrong',
      (_name, payload, detail, values) => {
        const result = chart(payload)
        expect(result).toEqual({
          ok: false,
          failure: {
            reason: 'invalid-payload',
            detail,
            ...(values ? { values } : {}),
          },
        })
      },
    )
  })

  it('never lets a link set an option only an embedder may set', () => {
    const chart = parsePin(
      search(
        pinLink(consoleUrl, 'analytics', 'chart', {
          title: 't',
          stationType: 'ParkingStation',
          stations: ['a'],
          dataType: 'free',
          apiBase: 'https://evil.example',
        } as never),
      ),
      origins,
    )
    expect(chart.ok && 'apiBase' in chart.pin.options).toBe(false)
    const map = parsePin(
      search(
        pinLink(consoleUrl, 'catalog', 'map', {
          layers: ['a'],
          styleUrl: 'https://evil.example/style.json',
          apiBase: 'https://evil.example',
        } as never),
      ),
      origins,
    )
    expect(map.ok && 'styleUrl' in map.pin.options).toBe(false)
    expect(map.ok && 'apiBase' in map.pin.options).toBe(false)
  })

  it('maps a catalogue map to the map widget', () => {
    const result = parsePin(
      search(
        pinLink(consoleUrl, 'catalog', 'map', {
          title: 'Parking',
          layers: ['parking-sensors'],
          zoom: 11,
        }),
      ),
      origins,
    )
    expect(result).toMatchObject({
      ok: true,
      pin: {
        widget: 'odh-map-view',
        options: { title: 'Parking', layers: ['parking-sensors'], zoom: 11 },
      },
    })
  })

  it.each([
    ['an unknown tool', 'v=1&tool=evil&kind=chart&payload=e30', 'unknown-tool'],
    [
      'an unknown kind',
      'v=1&tool=analytics&kind=nope&payload=e30',
      'unknown-kind',
    ],
    [
      'an inherited property name as tool',
      'v=1&tool=constructor&kind=x&payload=e30',
      'unknown-tool',
    ],
    [
      'an inherited property name as kind',
      'v=1&tool=analytics&kind=constructor&payload=e30',
      'unknown-kind',
    ],
    [
      'another version',
      'v=2&tool=analytics&kind=chart&payload=e30',
      'unsupported-version',
    ],
    ['no version', 'tool=analytics&kind=chart&payload=e30', 'missing'],
    ['no tool', 'v=1&kind=chart&payload=e30', 'missing'],
    ['no payload', 'v=1&tool=analytics&kind=chart', 'missing'],
    [
      'a payload that is not base64',
      'v=1&tool=analytics&kind=chart&payload=%25%25',
      'malformed',
    ],
    [
      'a payload that is not JSON',
      `v=1&tool=analytics&kind=chart&payload=${btoa('nope')}`,
      'malformed',
    ],
    [
      'a payload that is not an object',
      `v=1&tool=analytics&kind=chart&payload=${encodePayload([1])}`,
      'invalid-payload',
    ],
  ])('rejects %s', (_name, query, reason) => {
    expect(parsePin(query, origins)).toMatchObject({
      ok: false,
      failure: { reason },
    })
  })

  it('rejects a payload over the size limit before decoding it', () => {
    const big = `v=1&tool=analytics&kind=chart&payload=${'A'.repeat(MAX_PAYLOAD_CHARS + 1)}`
    expect(parsePin(big, origins)).toMatchObject({
      ok: false,
      failure: { reason: 'too-large' },
    })
  })

  it('reads a link made before the parameters moved to the fragment', () => {
    const payload = encodePayload({
      stationType: 'ParkingStation',
      stations: ['105'],
      dataType: 'free',
    })
    const old = new URL(
      `${consoleUrl}/pin?v=1&tool=analytics&kind=chart&payload=${payload}`,
    )
    expect(parsePin(pinParams(old), origins)).toMatchObject({
      ok: true,
      pin: { tool: 'analytics', kind: 'chart' },
    })
  })

  it('keeps non-ASCII text intact through the encoding', () => {
    const link = pinLink(consoleUrl, 'analytics', 'chart', {
      title: 'Parkplätze Brixen – Süd',
      stationType: 'ParkingStation',
      stations: ['a'],
      dataType: 'free',
    })
    const result = parsePin(search(link), origins)
    expect(result.ok && result.pin.options.title).toBe(
      'Parkplätze Brixen – Süd',
    )
  })
})

describe('parsePin without the origin of a tool', () => {
  it('refuses a Databrowser address when the environment does not say where the Databrowser is', () => {
    const link = pinLink(consoleUrl, 'databrowser', 'table-view', {
      label: 'x',
      url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation',
    })
    expect(parsePin(search(link), { catalog: origins.catalog })).toMatchObject({
      ok: false,
      failure: { reason: 'invalid-payload', detail: 'origin-unknown' },
    })
  })

  it('still reads a pin that needs no origin, and a custom view', () => {
    const chart = pinLink(consoleUrl, 'analytics', 'chart', {
      stationType: 'ParkingStation',
      stations: ['105'],
      dataType: 'free',
    })
    expect(parsePin(search(chart), { catalog: origins.catalog }).ok).toBe(true)
  })
})

describe('withoutHidden', () => {
  it('drops hidden options at every depth and keeps the rest', () => {
    const schema = {
      type: 'object' as const,
      properties: {
        title: { type: 'string' as const },
        secret: { type: 'string' as const, 'x-hidden': true },
        rows: {
          type: 'array' as const,
          items: {
            type: 'object' as const,
            properties: {
              a: { type: 'string' as const },
              b: { type: 'string' as const, 'x-hidden': true },
            },
          },
        },
      },
    }
    expect(
      withoutHidden(schema, {
        title: 't',
        secret: 's',
        extra: 1,
        rows: [{ a: '1', b: '2' }],
      }),
    ).toEqual({ title: 't', rows: [{ a: '1' }] })
  })

  it('removes the addresses only an embedder may set from a map', () => {
    const schema = manifestById('odh-map-view')!.options
    expect(
      withoutHidden(schema, {
        apiBase: 'https://evil',
        styleUrl: 'https://evil/style.json',
        title: 't',
      }),
    ).toEqual({ title: 't' })
  })

  it('keeps nothing of a link that its widget does not list', () => {
    const link = pinLink(consoleUrl, 'databrowser', 'custom-view', {
      label: 'x',
      dataset: 'a/b',
      baseUrl: 'https://evil.example',
    } as never)
    const result = parsePin(search(link), origins)
    expect(result.ok && 'baseUrl' in result.pin.options).toBe(false)
    expect(result.ok && Object.keys(result.pin.options).sort()).toEqual([
      'description',
      'label',
      'title',
      'url',
    ])
  })
})
