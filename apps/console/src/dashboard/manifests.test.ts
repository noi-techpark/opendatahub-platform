import { afterEach, describe, expect, it } from 'vitest'
import {
  hasAccess,
  hasOptions,
  isSample,
  manifestById,
  manifests,
  offeredTo,
  storeWidgetManifest,
  trustedManifests,
} from './manifests.ts'
import { configureSpecWidgets, mapPin } from '../../test/store-widgets.ts'
import { config } from '../../test/support.ts'
import { trustedWidgets } from './trusted.ts'
import trustedStoreTags from '../../public/trusted-store-tags.json'
import type { TrustedWidget } from './trusted.ts'
import { holderOf } from './roles.ts'
import { storedOptions } from './options.ts'
import { categories } from './types.ts'
import type { WebcomponentManifest, WidgetManifest } from './types.ts'

const editor = holderOf([
  {
    clientId: 'opendatahub-catalog',
    label: 'Catalog',
    roles: [{ name: 'catalog-editor', inherited: false }],
  },
])
const nobody = holderOf([])

const gated = {
  ...manifestById('console.tokens')!,
  id: 'console.gated',
  requiredRole: 'opendatahub-catalog:catalog-editor',
} as WidgetManifest

describe('roles', () => {
  it('names a role as <client id>:<role>', () => {
    expect([...editor.roles]).toEqual(['opendatahub-catalog:catalog-editor'])
    expect(nobody.roles.size).toBe(0)
  })

  it('does not take a role of another API for the one asked', () => {
    const other = holderOf([
      {
        clientId: 'odh-api-core',
        label: 'Core',
        roles: [{ name: 'catalog-editor', inherited: false }],
      },
    ])
    expect(hasAccess(gated, other)).toBe(false)
    expect(hasAccess(gated, editor)).toBe(true)
  })
})

describe('the catalogue', () => {
  it('offers a widget without a role to everyone', () => {
    const ids = offeredTo(nobody).map((manifest) => manifest.id)
    expect(ids).toEqual(
      expect.arrayContaining([
        'console.tokens',
        'odh-map-view',
        'odh-timeseries-chart',
      ]),
    )
  })

  it('leaves out what needs a role the person lacks and what was hidden', () => {
    const hidden = {
      ...manifestById('console.tokens')!,
      id: 'console.hidden',
      hidden: true,
    }
    const list = [...manifests, gated, hidden]
    expect(offeredTo(nobody, list).map((m) => m.id)).not.toContain(
      'console.gated',
    )
    expect(offeredTo(editor, list).map((m) => m.id)).toContain('console.gated')
    expect(offeredTo(editor, list).map((m) => m.id)).not.toContain(
      'console.hidden',
    )
  })

  it('knows the widgets of the console, the example ones among them, and no My tools', () => {
    expect(manifests.map((m) => m.id).sort()).toEqual([
      'console.changelog',
      'console.link',
      'console.sample.datasets',
      'console.sample.datasets-count',
      'console.sample.new-datasets',
      'console.sample.rate-limit',
      'console.sample.requests',
      'console.sample.requests-per-day',
      'console.sample.success',
      'console.section-title',
      'console.text',
      'console.tokens',
      'odh-map-view',
      'odh-timeseries-chart',
      'store',
    ])
  })

  it('maps catalogue categories onto the console ones and leaves an unknown one in Account', () => {
    const built = (tag: string, category: string) => ({
      tag,
      version: '1.0.0',
      url: `/widgets/${tag}@1.0.0.js`,
      integrity: 'sha384-x',
      title: tag,
      description: '',
      category,
      defaultSize: { w: 1, h: 1 },
      minSize: { w: 1, h: 1 },
      options: { type: 'object' as const, properties: {} },
    })
    const [x, y] = trustedManifests(
      [
        { kind: 'packaged', tag: 'odh-x' },
        { kind: 'packaged', tag: 'odh-y' },
      ],
      [built('odh-x', 'Shortcuts'), built('odh-y', 'Operations')],
    )
    expect(x).toMatchObject({ id: 'odh-x', category: 'shortcuts' })
    expect(y!.category).toBe('account')
  })

  it('lists the layout widgets first, then the account ones', () => {
    const sorted = offeredTo(nobody)
      .sort(
        (a, b) =>
          categories.indexOf(a.category) - categories.indexOf(b.category),
      )
      .map((manifest) => manifest.id)
    expect(sorted.slice(0, 2)).toEqual([
      'console.section-title',
      'console.text',
    ])
    expect(categories[0]).toBe('layout')
  })

  it('frames the layout widgets and the link, which draws its own tile, without a title bar, and the rest as tiles', () => {
    const plain = manifests
      .filter((manifest) => manifest.frame === 'plain')
      .map((manifest) => manifest.id)
      .sort()
    expect(plain).toEqual([
      'console.link',
      'console.section-title',
      'console.text',
    ])
  })

  it('offers the link as a plain Link, with no tool in its name', () => {
    const link = manifestById('console.link')!
    expect(link.title).toBe('Link')
    expect(link.category).toBe('shortcuts')
    expect(`${link.title} ${link.description}`).not.toMatch(/databrowser/i)
  })

  it('sizes a section title full width and one to two rows high', () => {
    const title = manifestById('console.section-title')!
    expect(title.defaultSize).toEqual({ w: 12, h: 1 })
    expect(title.minSize.h).toBe(1)
    expect(title.maxSize).toEqual({ w: 12, h: 2 })
  })

  it('has options only where the person can set one', () => {
    expect(hasOptions(manifestById('console.tokens')!)).toBe(false)
    expect(hasOptions(manifestById('odh-timeseries-chart')!)).toBe(true)
  })
})

describe('storedOptions', () => {
  it('keeps hidden options out of what is stored, and corrects the rest', () => {
    const chart = manifestById('odh-timeseries-chart')!
    const { options, errors } = storedOptions(chart, {
      apiBase: 'https://evil.example',
      period: 'forever',
      stations: ['1', '2', '3', '4', '5'],
    })
    expect(options).not.toHaveProperty('apiBase')
    expect(options.period).toBe('3d')
    expect(options.stations).toHaveLength(4)
    expect(errors.length).toBeGreaterThan(0)
  })
})

describe('the trusted registration', () => {
  it('drives both tiers: every manifest but the one of untrusted store widgets comes from it, in its order', () => {
    const trustedIds = trustedWidgets.map((entry) =>
      entry.kind === 'console' ? entry.id : entry.tag,
    )
    expect(manifests.map((manifest) => manifest.id)).toEqual([
      ...trustedIds,
      storeWidgetManifest.id,
    ])
    expect(manifests.filter((manifest) => manifest.risky)).toEqual([
      storeWidgetManifest,
    ])
    expect(offeredTo(nobody).map((manifest) => manifest.id)).not.toContain(
      storeWidgetManifest.id,
    )
  })

  it('offers a packaged widget only when it lists it', () => {
    const chart = {
      ...(manifestById('odh-timeseries-chart') as WebcomponentManifest),
    }
    const built = {
      tag: chart.tag,
      version: chart.version,
      url: chart.scripts[0]!.url,
      integrity: chart.scripts[0]!.integrity,
      title: chart.title,
      description: chart.description,
      category: 'Charts',
      defaultSize: chart.defaultSize,
      minSize: chart.minSize,
      options: chart.options,
    }
    expect(trustedManifests([], [built])).toEqual([])
    expect(
      trustedManifests([{ kind: 'packaged', tag: chart.tag }], [built]),
    ).toHaveLength(1)
  })

  it('refuses a packaged entry whose widget is not built', () => {
    expect(() =>
      trustedManifests([{ kind: 'packaged', tag: 'odh-missing' }], []),
    ).toThrow(/odh-missing is trusted but/)
  })

  it('declares a token only for the API an element names, and none for the others', () => {
    const declared = (entry: TrustedWidget) =>
      entry.kind === 'console' ? undefined : entry.token
    expect(
      Object.fromEntries(
        trustedWidgets
          .filter((entry) => declared(entry))
          .map((entry) => [
            entry.kind === 'console' ? '' : entry.tag,
            declared(entry),
          ]),
      ),
    ).toEqual({ 'odh-map-view': 'catalog' })
    expect(storeWidgetManifest).not.toHaveProperty('token')
  })
})

describe('the trusted widgets of the webcomponent store', () => {
  const pin = {
    id: '0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d10',
    version: '2.0.0',
    scripts: [
      {
        url: 'https://cdn.example/dist/0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d10/2.0.0/odh-map-view.js',
        integrity: `sha384-${'B'.repeat(64)}`,
      },
    ],
  }

  afterEach(() => {
    configureSpecWidgets({ trustedStoreWidgets: { 'odh-map-view': mapPin } })
  })

  it('take the version and the files the environment pins', () => {
    configureSpecWidgets({ trustedStoreWidgets: { 'odh-map-view': pin } })
    expect(manifestById('odh-map-view')).toMatchObject({
      delivery: 'store',
      version: '2.0.0',
      scripts: pin.scripts,
      unavailable: false,
    })
  })

  it('are not offered where the environment pins no version, but stay known so a dashboard keeps them', () => {
    configureSpecWidgets({})
    expect(offeredTo(nobody).map((m) => m.id)).not.toContain('odh-map-view')
    expect(manifestById('odh-map-view')).toMatchObject({
      unavailable: true,
      scripts: [],
    })
    expect(offeredTo(nobody).map((m) => m.id)).toContain('odh-timeseries-chart')
  })

  it('offer the chart only where the environment names its timeseries API, which it reads', () => {
    const chart = manifestById('odh-timeseries-chart') as WebcomponentManifest
    expect(chart.embedderOptions?.(config)).toEqual({
      apiBase: 'https://timeseries.example',
    })
    configureSpecWidgets({ timeseriesApiUrl: undefined })
    expect(offeredTo(nobody).map((m) => m.id)).not.toContain(
      'odh-timeseries-chart',
    )
    expect(chart.unavailable).toBe(true)
  })

  it('ignore a pin for an element the registration does not list', () => {
    configureSpecWidgets({
      trustedStoreWidgets: { 'odh-map-view': mapPin, 'evil-widget': pin },
    })
    expect(manifestById('evil-widget')).toBeUndefined()
  })

  it('carry the options of the map element, and keep every option of the console widget they replace', () => {
    const map = manifestById('odh-map-view')!
    const options = Object.keys(map.options.properties)
    for (const name of [
      'title',
      'lng',
      'lat',
      'zoom',
      'layers',
      'rail',
      'category',
      'apiBase',
      'styleUrl',
    ]) {
      expect(options).toContain(name)
    }
    expect(options).toEqual(
      expect.arrayContaining([
        'detail',
        'tools',
        'cluster',
        'marker',
        'attribution',
      ]),
    )
    expect(map.options.properties.apiBase!['x-hidden']).toBe(true)
    expect(map.options.properties.styleUrl!['x-hidden']).toBe(true)
  })
})

describe('the widgets that show example data', () => {
  const samples = manifests.filter((manifest) => manifest.sample)

  it('are exactly the console.sample widgets, so the frame says so for them and no other', () => {
    expect(samples.map((manifest) => manifest.id).sort()).toEqual(
      manifests
        .map((manifest) => manifest.id)
        .filter((id) => id.startsWith('console.sample.'))
        .sort(),
    )
    expect(samples).toHaveLength(7)
    expect(isSample({ type: 'console.sample.requests' })).toBe(true)
    expect(isSample({ type: 'console.tokens' })).toBe(false)
    expect(isSample({ type: 'unknown' })).toBe(false)
  })

  it('are offered in a category the console has, with a description that says what they show', () => {
    for (const manifest of samples) {
      expect(categories).toContain(manifest.category)
      expect(manifest.description).toMatch(/example data/i)
      expect(offeredTo(nobody)).toContain(manifest)
    }
  })

  it('keep the four figures two to a row on the narrower grids', () => {
    for (const id of [
      'console.sample.requests',
      'console.sample.rate-limit',
      'console.sample.success',
      'console.sample.datasets-count',
    ]) {
      expect(manifestById(id)!.minSize.w).toBe(3)
    }
  })
})

describe('the tags the image trusts', () => {
  it('are the store entries of the registration, which the renderer refuses every other pin by', () => {
    expect(trustedStoreTags).toEqual(
      trustedWidgets.flatMap((entry) =>
        entry.kind === 'store' ? [entry.tag] : [],
      ),
    )
  })
})
