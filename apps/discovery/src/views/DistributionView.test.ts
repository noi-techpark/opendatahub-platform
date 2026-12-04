import { mapSymbolPaths } from 'opendatahub-vue-design/map'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'
import DistributionView from './DistributionView.vue'

// The map itself needs WebGL; the tests look at what the page hands to it.
vi.mock('../components/map/map-view.ts', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    MapView: defineComponent({
      props: {
        layers: { type: Array, default: () => [] },
        selected: { type: String, default: undefined },
        center: { type: Array, default: undefined },
        zoom: { type: Number, default: undefined },
      },
      emits: ['state', 'ready', 'update:visible', 'update:selected'],
      render() {
        return h(
          'div',
          {
            'data-test': 'map',
            'data-layers': JSON.stringify(this.layers),
            'data-selected': this.selected ?? '',
            'data-view': JSON.stringify([
              this.center ?? null,
              this.zoom ?? null,
            ]),
          },
          'map',
        )
      },
    }),
  }
})

const preview = {
  tiles: 'https://catalog.example/tiles/{z}/{x}/{y}.pbf',
  layers: ['stations'],
  minzoom: 8,
  maxzoom: 18,
}

const base = {
  id: 'parking.inventory',
  datasetId: 'parking',
  detail: { en: { title: 'Parking inventory', description: 'Car parks.' } },
  hasLanguage: ['en'],
  providers: [
    { provider: { id: 'a22', name: 'A22' }, license: 'CC0-1.0', closed: false },
  ],
  standard: { name: 'opendatahub-timeseries' },
  mediaType: 'application/json',
  nature: 'static',
  lifecycle: 'supported',
  accessURL: 'https://api.example/v2/parking',
  enhancement: { facts: [], recordCount: 12 },
  health: 'unknown',
}

const dataset = {
  id: 'parking',
  detail: { en: { title: 'Parking' } },
  categories: ['mobility'],
  tags: ['parking'],
  distributions: [],
  dataServices: [],
}

const schema = {
  distributionId: 'parking.inventory',
  recordCount: 12,
  fields: [
    {
      path: 'scode',
      type: 'string',
      fillPercentage: 100,
      distinctCount: 3,
      topValues: [],
    },
  ],
}

function problem(status: number) {
  return {
    error: { title: 'Problem', detail: 'nope' },
    response: new Response(null, { status }),
  }
}

async function open(
  path: string,
  options: {
    distribution?: object
    dataset?: object
    datasetAnswer?: () => unknown
    service?: (id: string) => unknown
    schema?: () => unknown
  } = {},
) {
  const client = fakeCatalog({
    '/v1/distributions/{id}': () => ok({ ...base, ...options.distribution }),
    '/v1/datasets/{id}':
      options.datasetAnswer ?? (() => ok({ ...dataset, ...options.dataset })),
    '/v1/data-services/{id}': (init) =>
      options.service
        ? options.service(
            (init as { params: { path: { id: string } } }).params.path.id,
          )
        : problem(404),
    '/v1/distributions/{id}/schema': options.schema ?? (() => ok(schema)),
    '/v1/tools': () => ok({ items: [] }),
    '/v1/changelog': () =>
      ok({
        items: [],
        total: 0,
        totalPages: 0,
        pagenumber: 1,
        pagesize: 3,
        facets: { kind: [], severity: [] },
      }),
  })
  const { plugins } = appPlugins(client)
  const empty = defineComponent({ render: () => h('div') })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['', '/get-data', '/map', '/schema', '/sample']
      .map((suffix) => ({
        path: `/distributions/:id${suffix}`,
        component: DistributionView,
        meta: {
          tab:
            suffix === '/get-data' ? 'getData' : suffix.slice(1) || 'overview',
        },
      }))
      .concat([{ path: '/:p(.*)*', component: empty, meta: { tab: '' } }]),
  })
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: {
      plugins: [...plugins.filter((p) => p !== plugins.at(-1)), router],
    },
    attachTo: document.body,
  })
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
  return { wrapper, router }
}

const tabNames = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('nav[aria-label="Distribution sections"] a')
    .map((a) => a.text())

describe('DistributionView tabs', () => {
  it('offers the overview and the schema when the schema exists', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download', 'Schema'])
  })

  it('offers no schema tab when the API says there is none', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download'])
  })

  it('offers the sample for a JSON GTFS-RT feed, and only for one', async () => {
    const feed = {
      nature: 'realtime',
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
    }
    const live = await open('/distributions/parking.inventory', {
      distribution: feed,
      schema: () => problem(404),
    })
    expect(tabNames(live.wrapper)).toEqual([
      'Overview',
      'API & download',
      'Map',
      'Sample',
    ])
    const refused = await open('/distributions/parking.inventory', {
      distribution: { ...feed, accessURL: 'javascript:alert(1)' },
      schema: () => problem(404),
    })
    expect(tabNames(refused.wrapper)).toEqual(['Overview', 'API & download'])
  })
})

describe('DistributionView redirect', () => {
  it('sends the schema path to the overview when there is no schema', async () => {
    const { router } = await open('/distributions/parking.inventory/schema', {
      schema: () => problem(404),
    })
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory',
    )
  })

  it('sends the sample path to the overview for a distribution that has no sample', async () => {
    const { router } = await open('/distributions/parking.inventory/sample')
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory',
    )
  })

  it('stays on the schema path when the schema failed to load, and offers to try again', async () => {
    const { wrapper, router } = await open(
      '/distributions/parking.inventory/schema',
      {
        schema: () => problem(400),
      },
    )
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory/schema',
    )
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download', 'Schema'])
    expect(wrapper.text()).toContain('The data could not be loaded.')
    expect(
      wrapper.findAll('button').some((b) => b.text() === 'Try again'),
    ).toBe(true)
  })

  it('shows the schema where it exists', async () => {
    const { wrapper, router } = await open(
      '/distributions/parking.inventory/schema',
    )
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory/schema',
    )
    expect(wrapper.text()).toContain('scode')
    expect(wrapper.text()).toContain(
      '1 fields · 1 with data · analysed over 12 records',
    )
    expect(wrapper.text()).not.toContain('wildcard keys')
  })

  it('explains the wildcard notation behind a help button, only when the schema uses it', async () => {
    const wildcard = {
      ...schema,
      fields: [{ ...schema.fields[0], path: 'values.*' }],
    }
    const { wrapper } = await open('/distributions/parking.inventory/schema', {
      schema: () => ok(wildcard),
    })
    expect(wrapper.text()).not.toContain('wildcard key')
    const help = wrapper.get('button[aria-label="About the field notation"]')
    expect(
      help.element.closest('[role="columnheader"]')?.textContent,
    ).toContain('Field')
    await help.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain(
      'A field with * is a wildcard key. [] marks the elements of a list.',
    )

    const plain = await open('/distributions/parking.inventory/schema')
    expect(
      plain.wrapper
        .find('button[aria-label="About the field notation"]')
        .exists(),
    ).toBe(false)
  })
})

describe('DistributionView schema filter in the URL', () => {
  const two = {
    ...schema,
    fields: [
      { ...schema.fields[0], path: 'scode' },
      { ...schema.fields[0], path: 'sname' },
    ],
  }
  const path = '/distributions/parking.inventory/schema'
  const rowsOf = (wrapper: ReturnType<typeof mount>) =>
    wrapper
      .findAll('[role="rowgroup"] [role="cell"]')
      .map((cell) => cell.text())

  it('opens the filter of the link', async () => {
    const { wrapper } = await open(`${path}?q=sname`, {
      schema: () => ok(two),
    })
    const input = wrapper.get('input[type="text"], input[type="search"]')
    expect((input.element as HTMLInputElement).value).toBe('sname')
    expect(wrapper.text()).toContain('sname')
    expect(wrapper.text()).not.toContain('scode')
  })

  it('writes what is typed into the URL after a pause and replaces the entry', async () => {
    const { wrapper, router } = await open(path, { schema: () => ok(two) })
    const length = window.history.length
    await wrapper
      .get('input[type="text"], input[type="search"]')
      .setValue('scode')
    expect(wrapper.text()).not.toContain('sname')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.q).toBe('scode'),
    )
    expect(window.history.length).toBe(length)
    expect(rowsOf(wrapper).length).toBeGreaterThan(0)
  })
})

describe('DistributionView schema tab', () => {
  const path = '/distributions/parking.inventory/schema'
  const field = (p: string, over: object = {}) => ({
    ...schema.fields[0],
    path: p,
    ...over,
  })
  const tree = {
    ...schema,
    recordCount: 1200,
    fields: [
      field('scode', {
        topValues: [{ value: 'Bolzano', count: 5 }],
        description: 'Station code',
      }),
      field('blank', { fillPercentage: 0 }),
      field('old', { deprecated: true }),
      field('address', {
        type: 'object',
        children: [
          field('address.city'),
          field('address.zip', { fillPercentage: 0 }),
        ],
      }),
    ],
  }
  const open_ = (suffix = '') =>
    open(`${path}${suffix}`, { schema: () => ok(tree) })
  const names = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[role="row"]').map((row) => row.text())

  it('says how many fields there are, with data and deprecated, over how many records', async () => {
    const { wrapper } = await open_()
    expect(wrapper.text()).toContain(
      '6 fields · 4 with data · 1 deprecated · analysed over 1,200 records',
    )
  })

  it('hides the fields without data and the deprecated ones from the filters, which the URL holds', async () => {
    const { wrapper, router } = await open_()
    const box = (label: RegExp) =>
      wrapper
        .findAll('label')
        .find((l) => label.test(l.text()))!
        .get('input')
    expect(names(wrapper).join(' ')).toContain('blank')
    await box(/Hide 2 fields without data/).setValue(true)
    await flushPromises()
    expect(router.currentRoute.value.query.empty).toBe('hide')
    expect(wrapper.text()).not.toContain('blank')
    expect(wrapper.text()).not.toContain('address.zip')
    await box(/Hide 1 deprecated field/).setValue(true)
    await flushPromises()
    expect(router.currentRoute.value.query.deprecated).toBe('hide')
    expect(wrapper.text()).not.toContain('old')
    expect(wrapper.text()).toContain('scode')
  })

  it('opens the filters of a link, and says when a filter keeps a match out of view', async () => {
    const { wrapper, router } = await open_('?empty=hide&q=zip')
    expect(wrapper.text()).toContain(
      '1 more field matches but is hidden by a filter.',
    )
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Show them')!
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.empty).toBeUndefined()
    expect(wrapper.text()).toContain('zip')
  })

  it('marks what the text finds, in names, descriptions and values', async () => {
    const { wrapper } = await open_('?q=bolz')
    expect(wrapper.findAll('mark').map((m) => m.text())).toEqual([])
    expect(wrapper.text()).toContain('1 matching fields')
    const byDescription = await open_('?q=station')
    expect(byDescription.wrapper.findAll('mark').map((m) => m.text())).toEqual([
      'Station',
    ])
  })

  it('opens the field of a link, shows it whatever the filters hide, and writes the field into the URL when one is opened', async () => {
    const { wrapper, router } = await open_('?empty=hide&field=blank')
    expect(wrapper.text()).toContain('blank')
    expect(wrapper.find('[id$="-details"]').exists()).toBe(true)
    await wrapper.get('button[aria-label="Details for scode"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.field).toBe('scode')
  })

  it('copies a link that keeps the filters and names the field', async () => {
    const writes: string[] = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (v: string) => void writes.push(v) },
    })
    const { wrapper } = await open_('?deprecated=hide&field=scode')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Copy link')!
      .trigger('click')
    await flushPromises()
    expect(writes[0]).toContain('/distributions/parking.inventory/schema?')
    expect(writes[0]).toContain('deprecated=hide')
    expect(writes[0]).toContain('field=scode')
  })

  it('shows the labels of the table in the language of the page', async () => {
    const { wrapper } = await open_()
    expect(wrapper.text()).toContain('no data')
    expect(wrapper.text()).toContain('deprecated')
  })

  it('puts one line about the data dictionary on the overview, with a link to the schema tab, and no table', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      schema: () => ok(tree),
    })
    const section = wrapper.get('section[aria-labelledby="dictionary"]')
    expect(section.text()).toContain('6 fields, 4 with data.')
    expect(section.get('a').attributes('href')).toBe(
      '/distributions/parking.inventory/schema',
    )
    expect(section.find('table, [role="table"]').exists()).toBe(false)
  })
})

describe('DistributionView overview', () => {
  const extent = [11.1, 46.4, 11.6, 46.7]

  it('says nothing about a time coverage the API does not have, nor about the action buttons', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    expect(wrapper.text()).not.toContain('Time covered')
    expect(wrapper.text()).not.toContain('Not applicable')
    expect(wrapper.text()).not.toContain('Actions apply to this distribution')
  })

  it('shows the time covered when there is one', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        enhancement: {
          facts: [],
          temporal: { start: '2019-05-01T00:00:00Z' },
        },
      },
    })
    expect(wrapper.text()).toContain('Time covered')
    expect(wrapper.text()).toContain('Since 2019')
  })

  it('draws the extent in a coverage panel, with its coordinates behind a toggle', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { enhancement: { facts: [], bbox: extent } },
    })
    expect(wrapper.text()).toContain('Geographic coverage')
    expect(wrapper.text()).not.toContain('11.1000')
    const toggle = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Show coordinates')!
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.text()).toContain('West 11.1000, south 46.4000')
  })

  it('has no coverage panel for a distribution without an extent', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    expect(wrapper.text()).not.toContain('Geographic coverage')
  })
})

describe('DistributionView map', () => {
  const tiled = { enhancement: { facts: [], bbox: [11, 46, 12, 47], preview } }

  it('has a map tab, and a link to it from the coverage panel, when there are tiles', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: tiled,
    })
    expect(tabNames(wrapper)).toEqual([
      'Overview',
      'API & download',
      'Map',
      'Schema',
    ])
    const link = wrapper.findAll('a').find((a) => a.text() === 'Open the map')
    expect(link?.attributes('href')).toBe(
      '/distributions/parking.inventory/map',
    )
  })

  it('draws the tiles of the distribution on its map tab', async () => {
    const { wrapper } = await open('/distributions/parking.inventory/map', {
      distribution: tiled,
    })
    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    const layers = JSON.parse(
      wrapper.get('[data-test="map"]').attributes('data-layers')!,
    )
    expect(layers).toHaveLength(1)
    expect(layers[0]).toMatchObject({
      id: 'parking.inventory',
      source: {
        type: 'tiles',
        url: preview.tiles,
        layers: ['stations'],
        minzoom: 8,
        maxzoom: 18,
      },
    })
  })

  describe('of a transit feed', () => {
    const network = {
      standard: { name: 'gtfs' },
      mediaType: 'application/zip',
      enhancement: {
        facts: [],
        bbox: [11, 46, 12, 47],
        preview: { ...preview, layers: ['shapes', 'stops'] },
      },
    }

    it('has a switch for its routes and one for its stops, and draws each as a layer of its own', async () => {
      const { wrapper } = await open('/distributions/parking.inventory/map', {
        distribution: network,
      })
      await vi.waitFor(() =>
        expect(wrapper.find('[data-test="map"]').exists()).toBe(true),
      )
      const layers = JSON.parse(
        wrapper.get('[data-test="map"]').attributes('data-layers')!,
      )
      expect(layers.map((layer: { id: string }) => layer.id)).toEqual([
        'parking.inventory/routes',
        'parking.inventory/stops',
      ])
      expect(layers[1]).toMatchObject({
        title: 'Stops',
        marker: { symbol: 'stop' },
        source: { layers: ['stops'] },
      })
      const labels = wrapper
        .findAll('fieldset input[type="checkbox"]')
        .map((box) => box.element.closest('label')?.textContent?.trim())
      expect(labels).toEqual(['Routes', 'Stops'])
      const swatches = wrapper.findAll('fieldset li span[style]')
      expect(swatches[0]!.find('svg').exists()).toBe(false)
      expect(swatches[1]!.get('path').attributes('d')).toBe(mapSymbolPaths.stop)
    })

    it('keeps the layer that is on in the address', async () => {
      const { wrapper, router } = await open(
        '/distributions/parking.inventory/map',
        { distribution: network },
      )
      await vi.waitFor(() =>
        expect(wrapper.find('fieldset').exists()).toBe(true),
      )
      await wrapper
        .findAll('fieldset input[type="checkbox"]')[0]!
        .setValue(false)
      await vi.waitFor(() =>
        expect(router.currentRoute.value.query.layers).toBe(
          'parking.inventory/stops',
        ),
      )
    })
  })

  it('opens the record and the view of the link', async () => {
    const { wrapper } = await open(
      '/distributions/parking.inventory/map?map=14/46.5/11.35&sel=parking.inventory:12',
      { distribution: tiled },
    )
    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    const map = wrapper.get('[data-test="map"]')
    expect(map.attributes('data-selected')).toBe('parking.inventory:12')
    expect(map.attributes('data-view')).toBe('[[11.35,46.5],14]')
  })

  it('has no map tab without tiles, and sends its path to the overview', async () => {
    const { wrapper, router } = await open(
      '/distributions/parking.inventory/map',
    )
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download', 'Schema'])
    expect(router.currentRoute.value.path).toBe(
      '/distributions/parking.inventory',
    )
  })
})

describe('DistributionView map of a vehicle feed', () => {
  const feed = {
    id: 'transit.vehicles',
    datasetId: 'transit',
    nature: 'realtime',
    standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
    accessURL: 'https://feeds.example/vehicles',
    enhancement: { facts: [] },
  }
  const position = JSON.stringify({
    entity: [
      {
        id: 'e1',
        vehicle: {
          vehicle: { id: 'bus-1', label: 'Line 1' },
          position: { latitude: 46.5, longitude: 11.3 },
        },
      },
    ],
  })
  const reads = vi.fn(async () => new Response(position))

  afterEach(() => {
    reads.mockClear()
    vi.unstubAllGlobals()
  })

  it('has a map tab that draws the feed live as callouts', async () => {
    vi.stubGlobal('fetch', reads)
    const { wrapper } = await open('/distributions/transit.vehicles/map', {
      distribution: feed,
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).toContain('Map')
    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    await vi.waitFor(() => {
      const layers = JSON.parse(
        wrapper.get('[data-test="map"]').attributes('data-layers')!,
      )
      expect(layers[0]).toMatchObject({
        id: 'transit.vehicles',
        source: { type: 'live', marker: 'callout' },
      })
      expect(layers[0].source.features).toHaveLength(1)
    })
    expect(reads).toHaveBeenCalledWith(
      'https://feeds.example/vehicles',
      expect.objectContaining({ credentials: 'omit' }),
    )
  })

  it('has no map tab for a feed the map cannot draw', async () => {
    const { wrapper } = await open('/distributions/transit.vehicles', {
      distribution: {
        ...feed,
        standard: { name: 'gtfs-rt', entity: 'Alert' },
      },
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).not.toContain('Map')
  })
})

describe('DistributionView links', () => {
  it('leaves out the link to data whose URL is not http or https', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { accessURL: 'javascript:alert(1)' },
    })
    const hrefs = wrapper.findAll('[href]').map((a) => a.attributes('href'))
    expect(hrefs.some((href) => href?.startsWith('javascript:'))).toBe(false)
  })

  it('links the data in the Access URL row when it is http or https, in the same tab, with a copy icon button beside it', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    const link = wrapper
      .findAll('a')
      .find((a) => a.attributes('href') === 'https://api.example/v2/parking')!
    expect(link.attributes('target')).toBeUndefined()
    const copy =
      link.element.parentElement!.querySelector('button[aria-label]')!
    expect(copy.getAttribute('aria-label')).toBe('Copy address')
    expect(copy.textContent?.trim()).toBe('')
  })

  it('has neither an Open the data nor a Copy URL button in the header', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    const header = wrapper.get('header')
    expect(header.text()).not.toContain('Open the data')
    expect(header.text()).not.toContain('Copy URL')
    expect(
      header.findAll('button').filter((b) => b.text().startsWith('Copy')),
    ).toHaveLength(0)
  })
})

describe('DistributionView about block', () => {
  const frames = ['CompositeFrame', 'ResourceFrame', 'SiteFrame', 'A', 'B', 'C']
  const withFacts = {
    distribution: {
      standard: { name: 'netex', version: '1.2', entity: 'accommodation' },
      enhancement: {
        facts: [
          { key: 'lines', label: { en: 'Lines' }, value: 42 },
          { key: 'frames', label: { en: 'Frames' }, value: frames },
          { key: 'stops', label: { en: 'Stops' }, value: 0 },
        ],
        recordCount: 12,
      },
    },
  }

  it('holds the facts, with no Summary and no separate Facts section', async () => {
    const { wrapper } = await open(
      '/distributions/parking.inventory',
      withFacts,
    )
    const about = wrapper.get('aside dl')
    expect(about.text()).toContain('Lines')
    expect(about.text()).toContain('42')
    expect(about.text()).toContain('Records')
    expect(about.text()).not.toContain('Stops')
    const headings = wrapper.findAll('h2').map((h) => h.text())
    expect(headings).not.toContain('Summary')
    expect(headings).not.toContain('Facts')
    expect(
      headings.filter((h) => h === 'About this distribution'),
    ).toHaveLength(1)
  })

  it('expands a list of values in place and puts it back', async () => {
    const { wrapper } = await open(
      '/distributions/parking.inventory',
      withFacts,
    )
    const more = wrapper.get('aside dl button')
    expect(more.text()).toBe('+3')
    expect(more.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('aside dl').text()).not.toContain('SiteFrame, A')
    expect(wrapper.get('aside dl').text()).toContain(
      'CompositeFrame, ResourceFrame, SiteFrame',
    )
    await more.trigger('click')
    expect(more.text()).toBe('Show less')
    expect(more.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('aside dl').text()).toContain('SiteFrame, A, B, C')
    await more.trigger('click')
    expect(more.text()).toBe('+3')
  })

  it('names the list a button shortens, and keeps two lists apart', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        enhancement: {
          facts: [
            { key: 'frames', label: { en: 'Frames' }, value: frames },
            { key: 'kinds', label: { en: 'Kinds' }, value: frames },
            { key: 'clash', label: { en: 'Dataset' }, value: 5 },
          ],
        },
      },
    })
    const buttons = wrapper.findAll('aside dl button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.attributes('aria-label')).toBe(
      'Show 3 more values of Frames',
    )
    await buttons[0]!.trigger('click')
    expect(buttons[0]!.attributes('aria-label')).toBe('Show less of Frames')
    expect(buttons[0]!.text()).toBe('Show less')
    expect(buttons[1]!.text()).toBe('+3')
    expect(wrapper.findAll('aside dt').map((dt) => dt.text())).toEqual(
      expect.arrayContaining(['Dataset']),
    )
    expect(
      wrapper.findAll('aside dt').filter((dt) => dt.text() === 'Dataset'),
    ).toHaveLength(1)
  })

  it('names the format plainly in the header and gives the version and type to the facts', async () => {
    const { wrapper } = await open(
      '/distributions/parking.inventory',
      withFacts,
    )
    const tags = wrapper.findAll('header span').map((tag) => tag.text())
    expect(tags).toContain('NeTEx')
    expect(tags.some((tag) => tag.includes('·') && tag.includes('1.2'))).toBe(
      false,
    )
    const about = wrapper.get('aside dl').text()
    expect(about).toContain('Version')
    expect(about).toContain('1.2')
    expect(about).toContain('Type')
    expect(about).toContain('accommodation')
  })
})

describe('DistributionView other distributions', () => {
  it('lists each one as its title over its format', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      dataset: {
        distributions: [
          {
            id: 'parking.inventory',
            title: { en: 'Parking inventory' },
            standard: { name: 'opendatahub-timeseries' },
            nature: 'static',
          },
          {
            id: 'parking.feed',
            title: { en: 'Parking feed' },
            standard: { name: 'gtfs-rt' },
            nature: 'realtime',
          },
        ],
      },
    })
    const links = wrapper.findAll('aside ul a')
    expect(links).toHaveLength(1)
    const [title, format] = links[0]!.findAll('span')
    expect(title?.text()).toBe('Parking feed')
    expect(format?.text()).toBe('GTFS-RT')
    expect(links[0]!.attributes('href')).toBe('/distributions/parking.feed')
  })
})

describe('DistributionView content sample', () => {
  const content = {
    standard: { name: 'opendatahub-content', entity: 'Accommodation' },
    accessURL: 'https://tourism.api.opendatahub.com/v1/Accommodation?lang=en',
  }
  const page = '/distributions/parking.inventory/sample'

  function stubFetch(answer: () => Promise<Response>) {
    const fetcher = vi.fn<(url: string) => Promise<Response>>(answer)
    vi.stubGlobal('fetch', fetcher)
    return fetcher
  }

  afterEach(() => vi.unstubAllGlobals())

  it('offers the Sample tab for content, and reads nothing until it is opened', async () => {
    const fetcher = stubFetch(async () => new Response('{}'))
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: content,
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download', 'Sample'])
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reads the first three records once and shows them as JSON with a copy button', async () => {
    const fetcher = stubFetch(
      async () =>
        new Response(
          JSON.stringify({
            TotalResults: 120,
            Items: [{ Id: 'a' }, { Id: 'b' }],
          }),
        ),
    )
    const { wrapper } = await open(page, {
      distribution: content,
      schema: () => problem(404),
    })
    await vi.waitFor(() => expect(wrapper.text()).toContain('"Id": "a"'))
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]![0]).toBe(
      'https://tourism.api.opendatahub.com/v1/Accommodation?lang=en&pagesize=3',
    )
    expect(wrapper.text()).toContain('Records shown: 2 of 120')
    expect(wrapper.text()).toContain('GET https://tourism.api.opendatahub.com')
    expect(
      wrapper.findAll('button[aria-label="Copy the sample"]').length,
    ).toBeGreaterThan(0)
  })

  it('says so while it reads, when the source does not answer, and when it has no records', async () => {
    stubFetch(() => new Promise(() => undefined))
    const waiting = await open(page, {
      distribution: content,
      schema: () => problem(404),
    })
    expect(waiting.wrapper.text()).toContain('Loading')

    stubFetch(async () => new Response('no', { status: 503 }))
    const failed = await open(page, {
      distribution: content,
      schema: () => problem(404),
    })
    await vi.waitFor(() =>
      expect(failed.wrapper.text()).toContain('The source did not answer'),
    )
    expect(failed.wrapper.text()).toContain('The source answered 503.')

    stubFetch(async () => new Response('{"TotalResults":0,"Items":[]}'))
    const empty = await open(page, {
      distribution: content,
      schema: () => problem(404),
    })
    await vi.waitFor(() =>
      expect(empty.wrapper.text()).toContain('The source returned no records.'),
    )
  })

  it('has no sample for a distribution that is upon request', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        ...content,
        providers: [{ provider: { id: 'a22', name: 'A22' }, closed: true }],
      },
      schema: () => problem(404),
    })
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download'])
  })
})

describe('DistributionView timeseries', () => {
  const observed = [
    {
      name: 'free',
      unit: 'count',
      type: 'Instantaneous',
      period: 300,
      url: 'https://api.example/v2/parking/free/latest',
    },
    { name: 'busy', unit: 'count', type: 'Instantaneous', period: 300 },
  ]

  it('lists the series in an accordion section like the others, open at once, with buttons only where the catalog gave a url', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { enhancement: { facts: [], timeseries: observed } },
    })
    const trigger = wrapper
      .findAll('button')
      .find((button) => button.text().startsWith('Timeseries'))!
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(trigger.text()).toContain('2')
    expect(wrapper.find('h2#timeseries').exists()).toBe(false)
    expect(
      wrapper
        .findAll('a[aria-label^="Open "]')
        .map((a) => a.attributes('href')),
    ).toEqual(['https://api.example/v2/parking/free/latest'])
  })

  it('follows the access and providers sections and comes before the keywords', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { enhancement: { facts: [], timeseries: observed } },
    })
    const titles = wrapper
      .findAll('h3 button')
      .map((button) => button.text().match(/^[A-Za-z]+/)![0])
    expect(titles.slice(0, 4)).toEqual([
      'Endpoints',
      'Providers',
      'Timeseries',
      'Keywords',
    ])
  })

  it('draws no section for a distribution without series', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    expect(
      wrapper.findAll('button').some((b) => b.text().startsWith('Timeseries')),
    ).toBe(false)
  })

  it('names the update time in the details card as Updated', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        enhancement: { facts: [], modified: '2026-11-20T08:00:00Z' },
      },
    })
    expect(wrapper.text()).toContain('Updated')
    expect(wrapper.text()).not.toContain('Last changed')
  })
})

describe('DistributionView API & download', () => {
  const path = '/distributions/parking.inventory/get-data'
  const service = {
    id: 'timeseries-api',
    title: { en: 'Timeseries API' },
    endpointURL: 'https://api.example/v2',
    authentication: 'optional',
    documentation: 'https://docs.example/timeseries',
    maxPageSize: 200,
  }

  it('is the second tab, with a path of its own', async () => {
    const { wrapper, router } = await open(path)
    expect(tabNames(wrapper)).toEqual(['Overview', 'API & download', 'Schema'])
    const link = wrapper
      .findAll('nav[aria-label="Distribution sections"] a')
      .find((a) => a.text() === 'API & download')
    expect(link?.attributes('href')).toBe(path)
    expect(router.currentRoute.value.path).toBe(path)
    expect(
      wrapper
        .get('nav[aria-label="Distribution sections"] [aria-current="page"]')
        .text(),
    ).toBe('API & download')
  })

  it('reads the data service from the dataset the distribution names', async () => {
    const { wrapper } = await open(path, {
      distribution: { accessService: 'timeseries-api' },
      dataset: { dataServices: [service] },
    })
    const text = wrapper.text()
    expect(text).toContain('Token optional')
    expect(text).toContain('limit (200 here, default 200)')
    const links = wrapper
      .findAll('[data-test="service-link"]')
      .map((a) => a.attributes('href'))
    expect(links).toEqual(['https://docs.example/timeseries'])
    expect(
      wrapper
        .findAll('a')
        .find((a) => a.text() === 'Create a token')
        ?.attributes('href'),
    ).toBe('https://console.example/credentials/new')
  })

  it('needs no token but offers one, with no links, for a distribution without a data service', async () => {
    const { wrapper } = await open(path)
    expect(wrapper.text()).toContain('No token needed')
    expect(wrapper.find('[data-test="token-notice"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="service-link"]').exists()).toBe(false)
  })

  it('needs a token for closed records whatever the data service says', async () => {
    const { wrapper } = await open(path, {
      distribution: {
        accessService: 'timeseries-api',
        providers: [
          {
            provider: { id: 'a22', name: 'A22' },
            closed: true,
            accessRequest: 'mailto:ask@example.org',
          },
        ],
      },
      dataset: { dataServices: [{ ...service, authentication: 'none' }] },
    })
    expect(wrapper.text()).toContain('Token needed for closed records')
    expect(
      wrapper
        .findAll('a')
        .find((a) => a.text() === 'Request access')
        ?.attributes('href'),
    ).toBe('/distributions/parking.inventory/request')
  })

  it('keeps the language of the link', async () => {
    const { wrapper } = await open(`${path}?view=python`)
    expect(
      wrapper
        .findAll('[role="tab"][aria-selected="true"]')
        .map((tab) => tab.text())
        .filter((name) => name === 'Python'),
    ).toEqual(['Python'])
  })

  describe('while the data service is not known yet', () => {
    const named = { accessService: 'timeseries-api' }
    const never = () => new Promise(() => {})

    it('waits for the dataset instead of saying no token is needed', async () => {
      const { wrapper } = await open(path, {
        distribution: named,
        datasetAnswer: never,
      })
      expect(wrapper.text()).toContain('Loading')
      expect(wrapper.text()).not.toContain('No token needed')
      expect(wrapper.find('[data-test="get-data"]').exists()).toBe(false)
    })

    it('shows the error with a way to try again when the dataset fails, and then the tab', async () => {
      let failing = true
      const { wrapper } = await open(path, {
        distribution: named,
        datasetAnswer: () =>
          failing ? problem(400) : ok({ ...dataset, dataServices: [service] }),
      })
      expect(wrapper.text()).toContain('The data could not be loaded.')
      expect(wrapper.text()).not.toContain('No token needed')
      expect(wrapper.find('[data-test="get-data"]').exists()).toBe(false)
      failing = false
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Try again')!
        .trigger('click')
      await vi.waitFor(() =>
        expect(wrapper.find('[data-test="get-data"]').exists()).toBe(true),
      )
      expect(wrapper.text()).toContain('Token optional')
    })

    it('does not wait for the dataset when the distribution names no service', async () => {
      const { wrapper } = await open(path, { datasetAnswer: never })
      expect(wrapper.find('[data-test="get-data"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('No token needed')
    })

    it('names the dataset by neither its id nor a guess before its title arrives, and by the title after', async () => {
      let answer: (value: unknown) => void = () => {}
      const { wrapper } = await open(path, {
        datasetAnswer: () => new Promise((resolve) => (answer = resolve)),
      })
      const crumbs = () => wrapper.get('nav[aria-label="Breadcrumb"]').text()
      expect(crumbs()).toContain('Loading…')
      expect(crumbs()).not.toContain('parking')
      answer(ok(dataset))
      await vi.waitFor(() => expect(crumbs()).toContain('Parking'))
    })

    it('reads a service the dataset does not list by its id', async () => {
      const asked: string[] = []
      const { wrapper } = await open(path, {
        distribution: named,
        dataset: { dataServices: [] },
        service: (id) => {
          asked.push(id)
          return ok({
            id,
            detail: { en: { title: 'Timeseries API' } },
            hasLanguage: ['en'],
            endpointURL: 'https://api.example/v2',
            authentication: 'optional',
            documentation: 'https://docs.example/timeseries',
            maxPageSize: 200,
            servesDatasets: [],
          })
        },
      })
      expect(asked).toEqual(['timeseries-api'])
      const text = wrapper.text()
      expect(text).toContain('Token optional')
      expect(text).not.toContain('No token needed')
      expect(text).toContain('limit (200 here, default 200)')
      expect(
        wrapper
          .findAll('[data-test="service-link"]')
          .map((link) => link.attributes('href')),
      ).toEqual(['https://docs.example/timeseries'])
    })

    it('shows the error with retry, never a token claim, when that service cannot be read', async () => {
      let failing = true
      const { wrapper } = await open(path, {
        distribution: named,
        dataset: { dataServices: [] },
        service: (id) =>
          failing
            ? problem(400)
            : ok({
                id,
                detail: { en: { title: 'Timeseries API' } },
                hasLanguage: ['en'],
                endpointURL: 'https://api.example/v2',
                authentication: 'optional',
                servesDatasets: [],
              }),
      })
      expect(wrapper.text()).toContain('The data could not be loaded.')
      expect(wrapper.text()).not.toContain('No token needed')
      failing = false
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Try again')!
        .trigger('click')
      await vi.waitFor(() => expect(wrapper.text()).toContain('Token optional'))
    })
  })
})

describe('DistributionView on request', () => {
  const asking = {
    provider: { id: 'a22', name: 'A22' },
    closed: true,
    accessRequest: 'https://ask.example/a22',
  }
  const closed = { providers: [asking] }
  const main = (wrapper: ReturnType<typeof mount>) => wrapper.get('header')

  it('has Request access as the one primary action, with the open data link demoted', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: closed,
    })
    const actions = main(wrapper).findAll('a')
    const request = actions.find((a) => a.text() === 'Request access')!
    expect(request.attributes('href')).toBe(
      '/distributions/parking.inventory/request',
    )
    expect(request.classes()).toContain('bg-primary')
    expect(main(wrapper).text()).not.toContain('Open the data')
    expect(main(wrapper).text()).toContain('On request')
  })

  it('has no alert about the closed data and no note about browsers and realtime feeds', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        ...closed,
        nature: 'realtime',
        mediaType: 'application/x-protobuf',
      },
    })
    expect(wrapper.find('[data-test="closed-notice"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Without access')
    expect(wrapper.text()).not.toContain('A browser cannot read')
  })

  it('keeps the primary Request access in the header row of the title', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: closed,
    })
    const header = wrapper.get('header')
    const request = header
      .findAll('a')
      .find((a) => a.text() === 'Request access')!
    expect(request.classes()).toContain('bg-primary')
    const h1Row = header.get('h1').element.parentElement!.parentElement!
    expect(h1Row.contains(request.element)).toBe(true)
  })

  it('has the link back to the dataset on the row of the badges, above the title, and no switcher, no Updated line', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        ...closed,
        enhancement: { facts: [], modified: '2026-11-20T08:00:00Z' },
      },
      dataset: {
        distributions: [
          {
            id: 'parking.inventory',
            title: { en: 'A' },
            standard: { name: 'gtfs' },
            nature: 'static',
          },
          {
            id: 'parking.other',
            title: { en: 'B' },
            standard: { name: 'gtfs' },
            nature: 'static',
          },
        ],
      },
    })
    const header = wrapper.get('header')
    const badge = header
      .findAll('span')
      .find((n) => n.text() === 'Distribution')!
    const back = header
      .findAll('a[href="/datasets/parking"]')
      .find((a) => a.element.parentElement!.contains(badge.element))!
    expect(back).toBeDefined()
    expect(
      back.element.compareDocumentPosition(header.get('h1').element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(header.text()).not.toContain('distributions in this dataset')
    expect(header.text()).not.toContain('A22')
    expect(header.text()).not.toContain('CC0-1.0')
    expect(header.text()).not.toMatch(/Updated/)
  })

  it('leads each closed provider row to its own request when there are several', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        providers: [
          asking,
          {
            provider: { name: 'IDM' },
            closed: true,
            accessRequest: 'https://ask.example/idm',
          },
        ],
      },
    })
    const links = wrapper
      .findAll('a')
      .filter(
        (a) =>
          a.text() === 'Request access' &&
          a.attributes('href')!.includes('provider='),
      )
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/distributions/parking.inventory/request?provider=a22',
      '/distributions/parking.inventory/request?provider=IDM',
    ])
  })

  it('names the first named provider as the producer, not an entry that names none', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        providers: [
          { closed: false },
          { provider: { id: 'a22', name: 'A22' }, closed: false },
        ],
      },
    })
    const producer = wrapper
      .findAll('dd')
      .find((dd) => dd.find('a[href="/providers/a22"]').exists())
    expect(producer?.text()).toBe('A22')
  })

  it('links a registered provider and its technical provider to their pages, and names no provider the data does not name', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: {
        providers: [
          {
            provider: { id: 'a22', name: 'A22' },
            technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
            closed: false,
          },
          { technicalProvider: { name: 'Some host' }, closed: false },
        ],
      },
    })
    const cards = wrapper
      .findAll('li')
      .filter((li) => li.text().includes('Open'))
    const [first, second] = cards.slice(-2)
    expect(first!.findAll('a').map((a) => a.attributes('href'))).toEqual([
      '/providers/a22',
      '/providers/noi-techpark',
    ])
    expect(second!.text()).toContain('Provider not named')
    expect(second!.text()).toContain('Technical provider: Some host')
    expect(second!.findAll('a')).toHaveLength(0)
  })

  it('opens the providers section at once, with its request link to the request step', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: closed,
    })
    const providers = wrapper
      .findAll('button')
      .find((button) => button.text().startsWith('Providers'))!
    expect(providers.attributes('aria-expanded')).toBe('true')
    const links = wrapper
      .findAll('a')
      .filter((a) => a.text() === 'Request access')
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/distributions/parking.inventory/request',
      '/distributions/parking.inventory/request',
    ])
  })

  it('opens the providers section whether or not the data is on request, and has no Open tag for open data', async () => {
    const { wrapper } = await open('/distributions/parking.inventory')
    const providers = wrapper
      .findAll('button')
      .find((button) => button.text().startsWith('Providers'))!
    expect(providers.attributes('aria-expanded')).toBe('true')
    expect(main(wrapper).text()).not.toMatch(/Open$|On request/)
    expect(main(wrapper).text()).not.toContain('Open the data')
  })

  it('shows the access URL and the API documentation as the same kind of link', async () => {
    const { wrapper } = await open('/distributions/parking.inventory', {
      distribution: { accessService: 'timeseries-api' },
      service: () =>
        ok({
          id: 'timeseries-api',
          title: { en: 'Timeseries API' },
          endpointURL: 'https://api.example/v2',
          endpointDescription: 'https://api.example/docs',
          authentication: 'optional',
        }),
      dataset: {
        dataServices: [
          {
            id: 'timeseries-api',
            title: { en: 'Timeseries API' },
            endpointURL: 'https://api.example/v2',
            endpointDescription: 'https://api.example/docs',
            authentication: 'optional',
          },
        ],
      },
    })
    const address = wrapper
      .findAll('a[href="https://api.example/v2/parking"]')
      .find((a) => a.classes().includes('font-mono'))!
    const docs = wrapper
      .findAll('a[href="https://api.example/docs"]')
      .find((a) => a.classes().includes('font-mono'))!
    expect(docs.classes().sort()).toEqual(address.classes().sort())
    expect(address.classes()).toEqual(
      expect.arrayContaining(['text-accent', 'font-mono', 'underline']),
    )
  })
})
