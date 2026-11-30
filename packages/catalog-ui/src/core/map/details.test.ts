import { describe, expect, it } from 'vitest'
import type { Tool } from '../types.ts'
import {
  areaActions,
  featureRows,
  recordActions,
  type ActionContext,
  distributionPageUrl,
} from './details.ts'

const tool = (id: string, over: object = {}): Tool =>
  ({
    id,
    detail: {
      en: { title: `Open in ${id}`, description: `About ${id}` },
      de: { title: `In ${id} öffnen` },
    },
    icon: `https://${id}.example/icon.svg`,
    urlTemplate: `https://${id}.example/d/{distributionId}`,
    recordUrlTemplate: `https://${id}.example/d/{distributionId}/r/{recordId}`,
    areaUrlTemplate: `https://${id}.example/d/{distributionId}?bbox={bbox}`,
    appliesTo: { standards: [], natures: [] },
    ...over,
  }) as unknown as Tool

const distribution = {
  id: 'parking.inventory',
  datasetId: 'parking',
  standard: { name: 'opendatahub-content' as const },
  nature: 'static' as const,
  accessURL: 'https://api.example/parking',
}

const context = (over: Partial<ActionContext> = {}): ActionContext => ({
  tools: [tool('databrowser'), tool('analytics')],
  lang: 'en',
  labels: {
    api: 'Open the record in the API',
    catalog: 'Open this distribution',
    dataset: 'Open the dataset',
    area: (count, name) => `Open these ${count} places in ${name}`,
  },
  catalogSite: 'https://discovery.example/',
  ...over,
})

describe('featureRows', () => {
  it('lists the scalars of a record, labelled, and nothing the map keeps for itself', () => {
    expect(
      featureRows({
        id: 'a-1',
        title: 'Hidden',
        kind: 'x',
        data: '{}',
        cluster: false,
        count: 3,
        capacity_total: 120,
        open: true,
        empty: '  ',
        nested: { a: 1 },
        list: [1],
      }),
    ).toEqual([
      { key: 'id', label: 'Id', value: 'a-1' },
      { key: 'capacity_total', label: 'Capacity total', value: '120' },
      { key: 'open', label: 'Open', value: 'true' },
    ])
    expect(featureRows(undefined)).toEqual([])
  })

  it('writes the moment of a vehicle as a date in the language asked for, whichever way its feed gives it', () => {
    expect(featureRows({ timestamp: 1795642161 }, 'en')).toEqual([
      { key: 'timestamp', label: 'Timestamp', value: '25 Nov 2026, 21:29 UTC' },
    ])
    expect(featureRows({ timestamp: '1795642161' }, 'de')[0]!.value).toMatch(
      /^25\. Nov\.? 2026/,
    )
    expect(
      featureRows({ recorded_at: '2026-11-25T21:29:21Z' }, 'en')[0]!.value,
    ).toBe('25 Nov 2026, 21:29 UTC')
  })

  it('leaves a moment it cannot read as it is', () => {
    expect(featureRows({ timestamp: 'soon' })[0]!.value).toBe('soon')
  })
})

describe('recordActions', () => {
  it('opens the record in each tool that applies, then in the API, then in the catalog', () => {
    const actions = recordActions(
      distribution,
      'a/1 b',
      context(),
      'https://api.example/v1/Poi/a1',
    )
    expect(actions.map((action) => [action.kind, action.href])).toEqual([
      ['tool', 'https://databrowser.example/d/parking.inventory/r/a%2F1%20b'],
      ['tool', 'https://analytics.example/d/parking.inventory/r/a%2F1%20b'],
      ['api', 'https://api.example/v1/Poi/a1'],
      ['catalog', 'https://discovery.example/distributions/parking.inventory'],
      ['dataset', 'https://discovery.example/datasets/parking'],
    ])
    expect(actions[0]).toMatchObject({
      toolId: 'databrowser',
      label: 'Open in databrowser',
      description: 'About databrowser',
      icon: 'https://databrowser.example/icon.svg',
    })
  })

  it('writes the tool in the language of the page, English where it has none', () => {
    const [first, second] = recordActions(
      distribution,
      '1',
      context({ lang: 'de' }),
    )
    expect(first!.label).toBe('In databrowser öffnen')
    expect(second!.label).toBe('In analytics öffnen')
  })

  it('leaves out a tool that does not apply, has no record address or is not allowed', () => {
    const tools = [
      tool('gtfs-only', { appliesTo: { standards: ['gtfs'], natures: [] } }),
      tool('realtime-only', {
        appliesTo: { standards: [], natures: ['realtime'] },
      }),
      tool('stations-only', {
        appliesTo: { standards: [], natures: [], entities: ['ParkingStation'] },
      }),
      tool('table-only', { recordUrlTemplate: undefined }),
      tool('blocked'),
      tool('fine', {
        appliesTo: { standards: ['opendatahub-content'], natures: ['static'] },
      }),
    ]
    const actions = recordActions(
      distribution,
      '1',
      context({
        tools,
        allow: [
          'gtfs-only',
          'realtime-only',
          'stations-only',
          'table-only',
          'fine',
        ],
      }),
    )
    expect(
      actions.filter((a) => a.kind === 'tool').map((a) => a.toolId),
    ).toEqual(['fine'])
  })

  it('leaves out an address that is not http or https', () => {
    const actions = recordActions(
      distribution,
      '1',
      context({
        tools: [
          tool('x', { recordUrlTemplate: 'javascript:alert({recordId})' }),
        ],
      }),
      'javascript:alert(1)',
    )
    expect(actions.map((action) => action.kind)).toEqual(['catalog', 'dataset'])
  })

  it('has no catalog links for a site that is not http or https', () => {
    for (const catalogSite of [
      'javascript:alert(1)',
      'data:text/html,x',
      'not a url',
    ]) {
      const actions = recordActions(
        distribution,
        '1',
        context({ catalogSite, tools: [] }),
      )
      expect(actions, catalogSite).toEqual([])
    }
  })

  it('has no catalog links without a catalog site', () => {
    const actions = recordActions(
      distribution,
      '1',
      context({ catalogSite: undefined, tools: [] }),
    )
    expect(actions).toEqual([])
  })
})

describe('areaActions', () => {
  const area = {
    bbox: [11.1, 46.2, 11.5, 46.9] as [number, number, number, number],
    shape: 'POLYGON((11.1 46.2,11.5 46.2,11.5 46.9,11.1 46.2))',
  }

  it('opens the places of an area in each tool that has an area address', () => {
    const actions = areaActions(distribution, 12, area, context())
    expect(actions.map((a) => [a.label, a.href])).toEqual([
      [
        'Open these 12 places in Open in databrowser',
        'https://databrowser.example/d/parking.inventory?bbox=11.100000%2C46.200000%2C11.500000%2C46.900000',
      ],
      [
        'Open these 12 places in Open in analytics',
        'https://analytics.example/d/parking.inventory?bbox=11.100000%2C46.200000%2C11.500000%2C46.900000',
      ],
    ])
  })

  it('fills the shape as WKT, encoded as one value, and leaves the tool out when there is none', () => {
    const shaped = tool('shape', {
      areaUrlTemplate:
        'https://shape.example/d/{distributionId}?polygon={shape}',
    })
    const [only] = areaActions(
      distribution,
      3,
      area,
      context({ tools: [shaped] }),
    )
    expect(only!.href).toBe(
      `https://shape.example/d/parking.inventory?polygon=${encodeURIComponent(area.shape)}`,
    )
    expect(
      areaActions(
        distribution,
        3,
        { bbox: area.bbox },
        context({ tools: [shaped] }),
      ),
    ).toEqual([])
  })
})

describe('distributionPageUrl', () => {
  it('writes the page of a distribution on the catalog site, with or without a closing slash', () => {
    expect(distributionPageUrl('https://discovery.example/', 'a.b')).toBe(
      'https://discovery.example/distributions/a.b',
    )
    expect(distributionPageUrl('https://discovery.example', 'a b')).toBe(
      'https://discovery.example/distributions/a%20b',
    )
  })

  it('has no page for a site that is not http or https', () => {
    expect(distributionPageUrl('javascript:alert(1)//', 'a.b')).toBeUndefined()
  })
})
