import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { RouterView } from 'vue-router'
import { appPlugins, fakeCatalog, ok } from '../../test/support.ts'

// The map itself needs WebGL; the tests look at what the page hands to it.
vi.mock('../components/map/map-view.ts', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    MapView: defineComponent({
      props: {
        layers: { type: Array, default: () => [] },
        visible: { type: Array, default: undefined },
        selected: { type: String, default: undefined },
        center: { type: Array, default: undefined },
        zoom: { type: Number, default: undefined },
      },
      emits: ['state', 'ready', 'update:visible', 'update:selected'],
      render() {
        return h('div', {
          'data-test': 'map',
          'data-layers': JSON.stringify(this.layers),
          'data-visible': JSON.stringify(this.visible ?? null),
          'data-selected': this.selected ?? '',
          'data-view': JSON.stringify([this.center ?? null, this.zoom ?? null]),
        })
      },
    }),
  }
})

const tiles = (id: string) => ({
  tiles: `https://catalog.example/tiles/${id}/{z}/{x}/{y}.pbf`,
  layers: ['stations'],
  minzoom: 8,
  maxzoom: 18,
})

const summary = (id: string, nature = 'static', lifecycle = 'supported') => ({
  id,
  collectionId: 'parking-stations',
  title: { en: `Title of ${id}` },
  standard: { name: 'opendatahub-content' },
  mediaType: 'application/json',
  nature,
  lifecycle,
  closed: false,
  accessURL: 'https://api.example/',
  health: 'unknown',
})

const collection = {
  id: 'parking-stations',
  detail: { en: { title: 'Parking stations', description: 'Car parks.' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access: 'open',
  datasets: [],
  dataServices: [],
}

async function open(
  extra: object,
  path = '/collections/parking-stations',
  datasets: Record<string, object> = {},
) {
  const client = fakeCatalog({
    '/v1/collections/{id}': () => ok({ ...collection, ...extra }),
    '/v1/datasets/{id}': (init) => {
      const id = (init as { params: { path: { id: string } } }).params.path.id
      return ok({
        id,
        collectionId: 'parking-stations',
        detail: { en: { title: `Title of ${id}` } },
        nature: 'static',
        enhancement: { facts: [], ...datasets[id] },
      })
    },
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
  const { plugins, router } = appPlugins(client)
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const extent = { bbox: [11, 46, 12, 47] }
const withMap = { ...extent, preview: tiles('all') }

describe('CollectionView facts and coverage', () => {
  it('leaves out the time coverage when the collection has none, without a note about it', async () => {
    const { wrapper } = await open({})
    expect(wrapper.text()).not.toContain('Time coverage')
    expect(wrapper.text()).not.toContain('Across all datasets')
  })

  it('shows the time coverage when there is one', async () => {
    const { wrapper } = await open({
      temporal: { start: '2019-05-01T00:00:00Z' },
    })
    expect(wrapper.text()).toContain('Time coverage')
    expect(wrapper.text()).toContain('Since 2019')
  })

  it('links each registered owner to its page and keeps a free-text one as text', async () => {
    const { wrapper } = await open({
      owners: [{ id: 'a22', name: 'A22' }, { name: 'Some operator' }],
    })
    const owners = wrapper
      .findAll('dd')
      .find((dd) => dd.text().includes('A22'))!
    expect(owners.text()).toBe('A22 and Some operator')
    expect(owners.findAll('a').map((a) => a.attributes('href'))).toEqual([
      '/providers/a22',
    ])
  })

  it('has no geographic coverage panel when no dataset has geometry', async () => {
    const { wrapper } = await open({})
    expect(wrapper.text()).not.toContain('Geographic coverage')
    expect(wrapper.text()).not.toContain('No dataset has geometry')
  })

  it('draws the extent with its coordinates behind a toggle', async () => {
    const { wrapper } = await open(extent)
    expect(wrapper.text()).toContain('Geographic coverage')
    expect(wrapper.text()).not.toContain('46.0000')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Show coordinates')!
      .trigger('click')
    expect(wrapper.text()).toContain('West 11.0000, south 46.0000')
    expect(wrapper.text()).toContain('Hide coordinates')
  })
})

describe('CollectionView map tab', () => {
  const datasets = [
    summary('parking-stations.inventory'),
    summary('parking-stations.facilities'),
    summary('parking-stations.latest', 'realtime'),
    summary('parking-stations.old', 'static', 'retired'),
  ]
  const known = {
    'parking-stations.inventory': {
      preview: tiles('inventory'),
      bbox: [11, 46, 12, 47],
    },
    'parking-stations.facilities': { preview: tiles('facilities') },
  }
  const tabs = (wrapper: ReturnType<typeof mount>) =>
    wrapper
      .findAll('nav[aria-label="Collection sections"] a')
      .map((a) => a.text())

  it('has no tabs for a collection without tiles, and sends its map path to the overview', async () => {
    const { wrapper, router } = await open(
      {},
      '/collections/parking-stations/map',
    )
    expect(tabs(wrapper)).toEqual([])
    expect(router.currentRoute.value.path).toBe('/collections/parking-stations')
  })

  it('offers the overview and the map when there are tiles', async () => {
    const { wrapper } = await open(withMap)
    expect(tabs(wrapper)).toEqual(['Overview', 'Map'])
    const open_ = wrapper.findAll('a').find((a) => a.text() === 'Open the map')
    expect(open_?.attributes('href')).toBe('/collections/parking-stations/map')
  })

  const drawn = (wrapper: ReturnType<typeof mount>) =>
    (
      JSON.parse(
        wrapper.get('[data-test="map"]').attributes('data-layers')!,
      ) as { id: string; source: { url: string } }[]
    ).map((layer) => layer.id)

  const mapOf = async (path: string) => {
    const opened = await open({ ...withMap, datasets }, path, known)
    await vi.waitFor(() =>
      expect(opened.wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    return opened
  }

  it('lists the datasets that have tiles, all on, and draws each one', async () => {
    const { wrapper } = await mapOf('/collections/parking-stations/map')
    const boxes = wrapper.findAll('input[type="checkbox"]')
    expect(boxes).toHaveLength(2)
    expect(
      boxes.every((box) => (box.element as HTMLInputElement).checked),
    ).toBe(true)
    expect(drawn(wrapper)).toEqual([
      'parking-stations.facilities',
      'parking-stations.inventory',
    ])
    expect(wrapper.get('[data-test="map"]').attributes('data-visible')).toBe(
      'null',
    )
  })

  it('writes a dataset the person turns off into the URL, and all on is no parameter', async () => {
    const { wrapper, router } = await mapOf('/collections/parking-stations/map')
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(false)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.layers).toBe(
        'parking-stations.inventory',
      ),
    )
    expect(wrapper.get('[data-test="map"]').attributes('data-visible')).toBe(
      '["parking-stations.inventory"]',
    )
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(true)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.layers).toBeUndefined(),
    )
  })

  it('opens the layers, the view and the record of the link', async () => {
    const { wrapper } = await mapOf(
      '/collections/parking-stations/map?layers=parking-stations.facilities&map=13/46.5/11.35&sel=parking-stations.facilities:7',
    )
    const map = wrapper.get('[data-test="map"]')
    expect(map.attributes('data-visible')).toBe(
      '["parking-stations.facilities"]',
    )
    expect(map.attributes('data-selected')).toBe(
      'parking-stations.facilities:7',
    )
    expect(map.attributes('data-view')).toBe('[[11.35,46.5],13]')
    const boxes = wrapper.findAll('input[type="checkbox"]')
    expect(
      boxes.map((box) => (box.element as HTMLInputElement).checked),
    ).toEqual([true, false])
  })

  it('follows Back to the layers of the entry before', async () => {
    const { wrapper, router } = await mapOf('/collections/parking-stations/map')
    await router.push({
      path: '/collections/parking-stations/map',
      query: { layers: 'parking-stations.facilities' },
    })
    await flushPromises()
    expect(wrapper.get('[data-test="map"]').attributes('data-visible')).toBe(
      '["parking-stations.facilities"]',
    )
    router.back()
    await flushPromises()
    expect(wrapper.get('[data-test="map"]').attributes('data-visible')).toBe(
      'null',
    )
  })

  it('stops drawing a dataset the person turns off', async () => {
    const { wrapper } = await mapOf('/collections/parking-stations/map')
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(false)
    await flushPromises()
    expect(
      JSON.parse(wrapper.get('[data-test="map"]').attributes('data-visible')!),
    ).toEqual(['parking-stations.inventory'])
  })

  it('draws the collection’s own tiles when no dataset has any', async () => {
    const { wrapper } = await open(
      { ...withMap, datasets },
      '/collections/parking-stations/map',
    )
    await vi.waitFor(() =>
      expect(wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(0)
    expect(drawn(wrapper)).toEqual(['parking-stations'])
    const [layer] = JSON.parse(
      wrapper.get('[data-test="map"]').attributes('data-layers')!,
    )
    expect(layer.source.url).toBe(tiles('all').tiles)
  })
})

describe('CollectionView access', () => {
  const asking = {
    provider: { id: 'a22', name: 'A22' },
    closed: true,
    accessRequest: 'https://ask.example/a22',
  }
  const closedSummary = (id: string) => ({
    ...summary(id),
    closed: true,
    providers: [asking],
  })
  const header = (wrapper: ReturnType<typeof mount>) =>
    wrapper.get('header').text()
  const requestLinks = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('a').filter((a) => a.text() === 'Request access')

  it('says nothing about access for open data', async () => {
    const { wrapper } = await open({
      access: 'open',
      datasets: [summary('parking-stations.a')],
    })
    expect(header(wrapper)).not.toMatch(/request|open/i)
    expect(requestLinks(wrapper)).toHaveLength(0)
  })

  it('has no banner, no header button and no count of open datasets for a collection that is partly on request', async () => {
    const { wrapper } = await open({
      access: 'partly',
      datasets: [
        summary('parking-stations.open'),
        closedSummary('parking-stations.closed'),
      ],
    })
    expect(wrapper.text()).not.toContain('available on request')
    expect(wrapper.text()).not.toMatch(/\d+ of \d+ datasets are open/)
    expect(header(wrapper)).not.toContain('Request access')
    expect(header(wrapper)).not.toContain('On request')
    expect(wrapper.get('header').find('a.bg-primary').exists()).toBe(false)
    expect(wrapper.text()).toContain('Partly on request')
  })

  it('reads the access the catalog projected, and recomputes nothing', async () => {
    const { wrapper } = await open({
      access: 'open',
      datasets: [closedSummary('parking-stations.closed')],
    })
    expect(header(wrapper)).not.toContain('On request')
    expect(wrapper.text()).not.toContain('Partly')
  })

  it('tags a collection that is on request throughout, with a primary Request access in the header', async () => {
    const { wrapper } = await open({
      access: 'closed',
      datasets: [closedSummary('parking-stations.closed')],
    })
    expect(header(wrapper)).toContain('On request')
    const button = wrapper.get('header').get('a.bg-primary')
    expect(button.text()).toBe('Request access')
    expect(button.attributes('href')).toBe(
      '/collections/parking-stations/request',
    )
    expect(button.classes()).toContain('bg-primary')
    expect(requestLinks(wrapper).length).toBeGreaterThan(0)
  })

  it('shows no Request access when no provider says where to ask', async () => {
    const { wrapper } = await open({
      access: 'closed',
      datasets: [
        {
          ...summary('parking-stations.closed'),
          closed: true,
          providers: [{ provider: { id: 'a22', name: 'A22' }, closed: true }],
        },
      ],
    })
    expect(header(wrapper)).toContain('On request')
    expect(requestLinks(wrapper)).toHaveLength(0)
  })

  it('tags only Beta and Deprecated, never the supported lifecycle', async () => {
    for (const [lifecycle, shown] of [
      ['supported', false],
      ['beta', true],
      ['deprecated', true],
    ] as const) {
      const { wrapper } = await open({ lifecycle })
      expect(
        header(wrapper).includes(lifecycle === 'beta' ? 'Beta' : 'Deprecated'),
      ).toBe(shown)
      expect(wrapper.text()).not.toMatch(/Core|Production/)
    }
  })
})

describe('CollectionView header and details card', () => {
  const header = (wrapper: ReturnType<typeof mount>) => wrapper.get('header')

  it('shows nothing between the breadcrumb and the title: no category chip', async () => {
    const { wrapper } = await open({ modified: '2026-11-24T10:00:00Z' })
    const h = header(wrapper)
    const between = h.element.querySelector('h1')!.previousElementSibling
    expect(between?.textContent ?? '').not.toMatch(/Mobility/i)
    expect(h.text()).not.toMatch(/MOBILITY/i)
  })

  it('has no Updated line and no datasets line under the description, and the card still names the category and the update', async () => {
    const { wrapper } = await open({
      modified: '2026-11-24T10:00:00Z',
      datasets: [summary('parking-stations.a')],
    })
    const text = header(wrapper).text()
    const fromTitle = text.slice(text.indexOf(header(wrapper).get('h1').text()))
    expect(fromTitle).not.toContain('Updated')
    expect(fromTitle).not.toMatch(/Datasets/)
    expect(fromTitle).not.toContain('See the table')
    const card = wrapper.get('aside')
    expect(card.text()).toContain('Mobility')
    expect(card.text()).toContain('Last updated')
  })

  it('shows the availability in the card as the same tag as the cards, and open as plain text', async () => {
    const partly = await open({
      access: 'partly',
      datasets: [summary('parking-stations.a')],
    })
    const tag = partly.wrapper
      .get('aside')
      .findAll('span')
      .find((n) => n.text() === 'Partly on request')!
    expect(tag.classes()).toContain('border-line-strong')
    expect(tag.find('svg').exists()).toBe(true)
    const closed = await open({
      access: 'closed',
      datasets: [summary('parking-stations.a')],
    })
    const warning = closed.wrapper
      .get('aside')
      .findAll('span')
      .find((n) => n.text() === 'On request')!
    expect(warning.classes()).toContain('bg-warning-soft')
    const open_ = await open({
      access: 'open',
      datasets: [summary('parking-stations.a')],
    })
    const plain = open_.wrapper
      .get('aside')
      .findAll('span')
      .find((n) => n.text() === 'Open')!
    expect(plain.classes()).not.toContain('uppercase')
    expect(plain.find('svg').exists()).toBe(false)
  })
})
