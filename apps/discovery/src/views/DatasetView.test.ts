import { decodePayload } from '@opendatahub/pin'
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
  datasetId: 'parking-stations',
  title: { en: `Title of ${id}` },
  standard: { name: 'opendatahub-content' },
  mediaType: 'application/json',
  nature,
  lifecycle,
  closed: false,
  accessURL: 'https://api.example/',
  health: 'unknown',
})

const dataset = {
  id: 'parking-stations',
  detail: { en: { title: 'Parking stations', description: 'Car parks.' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  closed: false,
  distributions: [],
  dataServices: [],
}

async function open(
  extra: object,
  path = '/datasets/parking-stations',
  distributions: Record<string, object> = {},
) {
  const client = fakeCatalog({
    '/v1/datasets/{id}': () => ok({ ...dataset, ...extra }),
    '/v1/distributions/{id}': (init) => {
      const id = (init as { params: { path: { id: string } } }).params.path.id
      return ok({
        id,
        datasetId: 'parking-stations',
        detail: { en: { title: `Title of ${id}` } },
        nature: 'static',
        enhancement: { facts: [], ...distributions[id] },
      })
    },
    '/v1/tools': () => ok({ items: [] }),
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

describe('DatasetView pin to dashboard', () => {
  it('links a dataset with a map to a console pin of that dataset as a map', async () => {
    const { wrapper } = await open(withMap)
    const link = wrapper
      .findAll('a')
      .find((anchor) => anchor.text() === 'Pin map to my dashboard')
    expect(link).toBeDefined()
    const url = new URL(link!.attributes('href')!)
    expect(url.origin + url.pathname).toBe('https://console.example/pin')
    expect(url.searchParams.get('tool')).toBe('catalog')
    expect(url.searchParams.get('kind')).toBe('map')
    expect(decodePayload(url.searchParams.get('payload')!)).toEqual({
      title: 'Parking stations',
      layers: ['parking-stations'],
    })
  })

  it('offers no pin for a dataset without a map', async () => {
    const { wrapper } = await open({})
    expect(wrapper.text()).not.toContain('Pin map to my dashboard')
  })
})

describe('DatasetView facts and coverage', () => {
  it('leaves out the time coverage when the dataset has none, without a note about it', async () => {
    const { wrapper } = await open({})
    expect(wrapper.text()).not.toContain('Time coverage')
    expect(wrapper.text()).not.toContain('Across all distributions')
  })

  it('shows the time coverage when there is one', async () => {
    const { wrapper } = await open({
      temporal: { start: '2019-05-01T00:00:00Z' },
    })
    expect(wrapper.text()).toContain('Time coverage')
    expect(wrapper.text()).toContain('Since 2019')
  })

  it('has no geographic coverage panel when no distribution has geometry', async () => {
    const { wrapper } = await open({})
    expect(wrapper.text()).not.toContain('Geographic coverage')
    expect(wrapper.text()).not.toContain('No distribution has geometry')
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

describe('DatasetView map tab', () => {
  const distributions = [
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
    wrapper.findAll('nav[aria-label="Dataset sections"] a').map((a) => a.text())

  it('has no tabs for a dataset without tiles, and sends its map path to the overview', async () => {
    const { wrapper, router } = await open({}, '/datasets/parking-stations/map')
    expect(tabs(wrapper)).toEqual([])
    expect(router.currentRoute.value.path).toBe('/datasets/parking-stations')
  })

  it('offers the overview and the map when there are tiles', async () => {
    const { wrapper } = await open(withMap)
    expect(tabs(wrapper)).toEqual(['Overview', 'Map'])
    const open_ = wrapper.findAll('a').find((a) => a.text() === 'Open the map')
    expect(open_?.attributes('href')).toBe('/datasets/parking-stations/map')
  })

  const drawn = (wrapper: ReturnType<typeof mount>) =>
    (
      JSON.parse(
        wrapper.get('[data-test="map"]').attributes('data-layers')!,
      ) as { id: string; source: { url: string } }[]
    ).map((layer) => layer.id)

  const mapOf = async (path: string) => {
    const opened = await open({ ...withMap, distributions }, path, known)
    await vi.waitFor(() =>
      expect(opened.wrapper.find('[data-test="map"]').exists()).toBe(true),
    )
    return opened
  }

  it('lists the distributions that have tiles, all on, and draws each one', async () => {
    const { wrapper } = await mapOf('/datasets/parking-stations/map')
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

  it('writes a distribution the person turns off into the URL, and all on is no parameter', async () => {
    const { wrapper, router } = await mapOf('/datasets/parking-stations/map')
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
      '/datasets/parking-stations/map?layers=parking-stations.facilities&map=13/46.5/11.35&sel=parking-stations.facilities:7',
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
    const { wrapper, router } = await mapOf('/datasets/parking-stations/map')
    await router.push({
      path: '/datasets/parking-stations/map',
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

  it('stops drawing a distribution the person turns off', async () => {
    const { wrapper } = await mapOf('/datasets/parking-stations/map')
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(false)
    await flushPromises()
    expect(
      JSON.parse(wrapper.get('[data-test="map"]').attributes('data-visible')!),
    ).toEqual(['parking-stations.inventory'])
  })

  describe('opened by a link from before a feed was drawn as routes and stops', () => {
    const transit = {
      ...known,
      'parking-stations.inventory': {
        preview: { ...tiles('inventory'), layers: ['shapes', 'stops'] },
        bbox: [11, 46, 12, 47],
      },
    }
    const mapWith = async (query: string) => {
      const opened = await open(
        { ...withMap, distributions },
        `/datasets/parking-stations/map?${query}`,
        transit,
      )
      await vi.waitFor(() =>
        expect(opened.wrapper.find('[data-test="map"]').exists()).toBe(true),
      )
      return opened
    }

    it('reads the id of the feed in layers as its routes and its stops', async () => {
      const { wrapper, router } = await mapWith(
        'layers=parking-stations.inventory',
      )
      await vi.waitFor(() =>
        expect(router.currentRoute.value.query.layers).toBe(
          'parking-stations.inventory/routes,parking-stations.inventory/stops',
        ),
      )
      expect(
        JSON.parse(
          wrapper.get('[data-test="map"]').attributes('data-visible')!,
        ),
      ).toEqual([
        'parking-stations.inventory/routes',
        'parking-stations.inventory/stops',
      ])
      const checked = wrapper
        .findAll('input[type="checkbox"]')
        .map((box) => (box.element as HTMLInputElement).checked)
      expect(checked.filter(Boolean)).toHaveLength(2)
    })

    it('moves the record of the link to the part the map is to look in first', async () => {
      const { wrapper } = await mapWith('sel=parking-stations.inventory:stop/7')
      await vi.waitFor(() =>
        expect(
          wrapper.get('[data-test="map"]').attributes('data-selected'),
        ).toBe('parking-stations.inventory/routes:stop/7'),
      )
    })
  })

  it('draws the dataset’s own tiles when no distribution has any', async () => {
    const { wrapper } = await open(
      { ...withMap, distributions },
      '/datasets/parking-stations/map',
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
