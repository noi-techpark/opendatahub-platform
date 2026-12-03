import { mapSymbolPaths } from 'opendatahub-vue-design/map'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog, ok } from '../../../test/support.ts'
import DatasetMap from './DatasetMap.vue'

vi.mock('../map/map-view.ts', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    MapView: defineComponent({
      name: 'MapView',
      props: {
        layers: { type: Array, default: () => [] },
        visible: { type: Array, default: undefined },
        showLegend: { type: Boolean, default: true },
      },
      emits: ['state', 'ready', 'update:visible', 'update:selected'],
      render() {
        return h('div', { 'data-test': 'map' })
      },
    }),
  }
})

const preview = (id: string) => ({
  tiles: `https://catalog.example/tiles/${id}`,
  layers: ['l'],
  minzoom: 4,
  maxzoom: 18,
})

const summary = (id: string) => ({
  id,
  datasetId: 'd',
  title: { en: id },
  standard: { name: 'gtfs' },
  mediaType: 'x',
  nature: 'static',
  lifecycle: 'supported',
  closed: false,
  accessURL: 'https://x',
  health: 'unknown',
})

const vehicles = (id: string, over: object = {}) => ({
  ...summary(id),
  standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
  mediaType: 'application/json',
  nature: 'realtime',
  accessURL: `https://feeds.example/${id}`,
  ...over,
})

const dataset = (ids: string[], feeds: object[] = []) =>
  ({
    id: 'd',
    detail: { en: { title: 'D' } },
    distributions: [...ids.map(summary), ...feeds],
    preview: preview('all'),
  }) as never

type Answer = () => unknown

function mountMap(
  ids: string[],
  answers: Record<string, Answer>,
  feeds: object[] = [],
) {
  const client = fakeCatalog({
    '/v1/distributions/{id}': (init) =>
      answers[(init as { params: { path: { id: string } } }).params.path.id]!(),
  })
  const { plugins } = appPlugins(client)
  return mount(DatasetMap, {
    props: { dataset: dataset(ids, feeds), title: 'D' },
    global: { plugins },
  })
}

const answer = (id: string) => () =>
  ok({
    id,
    datasetId: 'd',
    detail: { en: { title: `Title ${id}` } },
    nature: 'static',
    enhancement: { facts: [], preview: preview(id) },
  })

const labels = (wrapper: ReturnType<typeof mountMap>) =>
  wrapper.findAll('fieldset li').map((li) => li.text())

describe('DatasetMap', () => {
  it('waits for the first answer, then draws the map and lists the rest as they arrive', async () => {
    let release: () => void = () => {}
    const slow = new Promise((resolve) => {
      release = () => resolve(answer('b')())
    })
    const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: () => slow })
    expect(wrapper.text()).toContain('Loading the maps of the distributions')
    await flushPromises()
    expect(wrapper.find('[data-test="map"]').exists()).toBe(true)
    expect(labels(wrapper)).toHaveLength(1)
    expect(wrapper.text()).toContain('Loading more distributions')
    release()
    await flushPromises()
    expect(labels(wrapper)).toHaveLength(2)
    expect(wrapper.text()).not.toContain('Loading more distributions')
  })

  it('keeps a distribution’s colour while the others arrive', async () => {
    let release: () => void = () => {}
    const slow = new Promise((resolve) => {
      release = () => resolve(answer('a')())
    })
    const wrapper = mountMap(['a', 'b'], { a: () => slow, b: answer('b') })
    await flushPromises()
    const before = wrapper.get('fieldset li span[style]').attributes('style')
    expect(before).toContain('--color-map-kind-2')
    release()
    await flushPromises()
    const swatches = wrapper.findAll('fieldset li span[style]')
    expect(swatches[0]!.attributes('style')).toContain('--color-map-kind-1')
    expect(swatches[1]!.attributes('style')).toContain('--color-map-kind-2')
  })

  it('lists the routes and the stops of a transit distribution as two layers under its name, and counts it once', async () => {
    const network = () =>
      ok({
        id: 'a',
        datasetId: 'd',
        detail: { en: { title: 'Title a' } },
        nature: 'static',
        enhancement: {
          facts: [],
          preview: { ...preview('a'), layers: ['shapes', 'stops'] },
        },
      })
    const wrapper = mountMap(['a', 'b'], { a: network, b: answer('b') })
    await flushPromises()
    expect(labels(wrapper)).toEqual([
      'RoutesTitle a',
      'StopsTitle a',
      'Title bStatic',
    ])
    expect(wrapper.text()).toContain('3 of 3 layers on')
    const layers = wrapper
      .findComponent({ name: 'MapView' })
      .props('layers') as Array<{ id: string; marker?: object }>
    expect(layers.map((layer) => layer.id)).toEqual([
      'a/routes',
      'a/stops',
      'b',
    ])
    expect(layers[1]!.marker).toEqual({ symbol: 'stop' })
    const swatches = wrapper.findAll('fieldset li span[style]')
    expect(swatches[0]!.find('svg').exists()).toBe(false)
    expect(swatches[1]!.get('path').attributes('d')).toBe(mapSymbolPaths.stop)
  })

  it('says so when some distribution’s tiles could not be read, and draws the others', async () => {
    const failing = () => ({
      error: { title: 'No', detail: 'no' },
      response: new Response(null, { status: 403 }),
    })
    const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: failing })
    await flushPromises()
    expect(wrapper.text()).toContain(
      'The map of some distributions could not be loaded.',
    )
    expect(labels(wrapper)).toEqual(['Title aStatic'])
    expect(wrapper.find('[data-test="map"]').exists()).toBe(true)
  })

  it('leaves a distribution the map cannot draw out of the tab, and counts only what it draws', async () => {
    const failing = () => ({
      error: { title: 'No', detail: 'no' },
      response: new Response(null, { status: 403 }),
    })
    const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: failing })
    await flushPromises()
    expect(wrapper.findAll('fieldset li')).toHaveLength(1)
    expect(wrapper.find('fieldset a').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Not on the map')
    expect(wrapper.text()).toContain('1 of 1 layers on')
  })

  it('puts show all and hide all above the list, and ties the rail to the height of the map', async () => {
    const wrapper = mountMap(['a'], { a: answer('a') })
    await flushPromises()
    const fieldset = wrapper.get('fieldset')
    const order = fieldset
      .findAll('button, ul')
      .map((node) => (node.element.tagName === 'UL' ? 'list' : node.text()))
    expect(order).toEqual(['Show all', 'Hide all', 'list'])
    expect(fieldset.classes()).toContain('absolute')
  })

  it('draws no key over the map: the rail beside it, or the sheet, is the key', async () => {
    const wrapper = mountMap(['a'], { a: answer('a') })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'MapView' }).props('showLegend')).toBe(
      false,
    )
  })

  it('has a filter for the layers only when there are more than eight', async () => {
    const ids = Array.from({ length: 9 }, (_, index) => `n${index}`)
    const many = mountMap(
      ids,
      Object.fromEntries(ids.map((id) => [id, answer(id)])),
    )
    await flushPromises()
    expect(many.find('input[type="search"]').exists()).toBe(true)
    await many.get('input[type="search"]').setValue('title n4')
    expect(labels(many)).toHaveLength(1)

    const few = mountMap(['a'], { a: answer('a') })
    await flushPromises()
    expect(few.find('input[type="search"]').exists()).toBe(false)
  })

  it('leaves the rail alone while a distribution has still to answer, then takes a change', async () => {
    let release: () => void = () => {}
    const slow = new Promise((resolve) => {
      release = () => resolve(answer('b')())
    })
    const answers: Record<string, Answer> = { a: answer('a'), b: () => slow }
    const client = fakeCatalog({
      '/v1/distributions/{id}': (init) =>
        answers[
          (init as { params: { path: { id: string } } }).params.path.id
        ]!(),
    })
    const { plugins, router } = appPlugins(client)
    await router.push('/datasets/d/map')
    const wrapper = mount(DatasetMap, {
      props: { dataset: dataset(['a', 'b']), title: 'D' },
      global: { plugins },
    })
    await flushPromises()
    expect(
      wrapper.get('fieldset').element.closest('[aria-busy="true"]'),
    ).not.toBeNull()
    const box = () => wrapper.findAll('input[type="checkbox"]')[0]!
    await box().setValue(false)
    await flushPromises()
    expect(router.currentRoute.value.query.layers).toBeUndefined()
    expect(wrapper.get('fieldset').element.inert).toBe(true)

    release()
    await flushPromises()
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false)
    expect(wrapper.get('fieldset').element.inert).toBe(false)
    const after = wrapper.findAll('input[type="checkbox"]')[0]!
    await after.setValue(true)
    await after.setValue(false)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.layers).toBe('b'),
    )
  })

  describe('the vehicle feeds of the dataset', () => {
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
    const feeds = [
      vehicles('d.vp'),
      vehicles('d.alerts', { standard: { name: 'gtfs-rt', entity: 'Alert' } }),
      vehicles('d.binary', { mediaType: 'application/octet-stream' }),
    ]
    const layersOf = (wrapper: ReturnType<typeof mountMap>) =>
      wrapper.findComponent({ name: 'MapView' }).props('layers') as Array<{
        id: string
        source: { type: string; marker?: string; features?: unknown[] }
      }>

    afterEach(() => {
      reads.mockClear()
      vi.unstubAllGlobals()
    })

    it('are rail layers drawn as callouts, and the feeds that cannot be drawn are not on the tab', async () => {
      vi.stubGlobal('fetch', reads)
      const wrapper = mountMap(['a'], { a: answer('a') }, feeds)
      await flushPromises()
      expect(wrapper.findAll('fieldset li input')).toHaveLength(2)
      expect(labels(wrapper)).toEqual(['Title aStatic', 'd.vpRealtime'])
      expect(wrapper.text()).toContain('2 of 2 layers on')
      const live = layersOf(wrapper).find((layer) => layer.id === 'd.vp')!
      expect(live.source.type).toBe('live')
      expect(live.source.marker).toBe('callout')
      expect(live.source.features).toHaveLength(1)
      expect(reads).toHaveBeenCalledTimes(1)
      expect(reads).toHaveBeenCalledWith(
        'https://feeds.example/d.vp',
        expect.objectContaining({ credentials: 'omit' }),
      )
    })

    it('include a protobuf feed, which is read as bytes and drawn as a layer of its own', async () => {
      const bytes = Uint8Array.from(
        atob('CgUKAzIuMBIjCgJlMiIdEgoNAAA6QhXNzDRBQg8KBWJ1cy0yEgZMaW5lIDI='),
        (char) => char.charCodeAt(0),
      )
      const protobuf = vi.fn(async () => new Response(bytes))
      vi.stubGlobal('fetch', protobuf)
      const wrapper = mountMap(['a'], { a: answer('a') }, [
        vehicles('d.pb', { mediaType: 'application/x-protobuf' }),
      ])
      await flushPromises()
      await vi.waitFor(() =>
        expect(
          layersOf(wrapper).find((layer) => layer.id === 'd.pb')!.source
            .features,
        ).toHaveLength(1),
      )
      expect(protobuf).toHaveBeenCalledWith(
        'https://feeds.example/d.pb',
        expect.objectContaining({
          headers: { Accept: 'application/x-protobuf' },
        }),
      )
    })

    it('are not read once the person turns them off, and are read again when on', async () => {
      vi.stubGlobal('fetch', reads)
      const client = fakeCatalog({
        '/v1/distributions/{id}': () => answer('a')(),
      })
      const { plugins, router } = appPlugins(client)
      await router.push('/datasets/d/map')
      const wrapper = mount(DatasetMap, {
        props: { dataset: dataset(['a'], feeds), title: 'D' },
        global: { plugins },
      })
      await flushPromises()
      expect(reads).toHaveBeenCalledTimes(1)
      const box = wrapper.findAll('input[type="checkbox"]')[1]!
      await box.setValue(false)
      await vi.waitFor(() =>
        expect(router.currentRoute.value.query.layers).toBe('a'),
      )
      await flushPromises()
      expect(wrapper.text()).not.toContain('vehicle')
      await box.setValue(true)
      await flushPromises()
      expect(reads).toHaveBeenCalledTimes(2)
      wrapper.unmount()
    })

    it('stop being read when the page is left', async () => {
      vi.useFakeTimers()
      vi.stubGlobal('fetch', reads)
      const wrapper = mountMap(['a'], { a: answer('a') }, feeds)
      await vi.advanceTimersByTimeAsync(0)
      expect(reads).toHaveBeenCalledTimes(1)
      wrapper.unmount()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(reads).toHaveBeenCalledTimes(1)
      vi.useRealTimers()
    })

    it('are the whole map of a dataset with no tiles of its own', async () => {
      vi.stubGlobal('fetch', reads)
      const wrapper = mountMap([], {}, feeds)
      await flushPromises()
      expect(labels(wrapper)[0]).toBe('d.vpRealtime')
      expect(wrapper.text()).toContain('1 of 1 layers on')
    })
  })

  it('keeps the very same map when the screen crosses the width of the rail', async () => {
    const listeners: Array<(event: { matches: boolean }) => void> = []
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: true,
          media: query,
          addEventListener: (_: string, listener: never) =>
            listeners.push(listener),
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: answer('b') })
    await flushPromises()
    const before = wrapper.get('[data-test="map"]').element
    expect(wrapper.find('fieldset').exists()).toBe(true)
    listeners.forEach((listener) => listener({ matches: false }))
    await flushPromises()
    expect(wrapper.find('fieldset').exists()).toBe(false)
    expect(wrapper.get('[data-test="map"]').element).toBe(before)
    listeners.forEach((listener) => listener({ matches: true }))
    await flushPromises()
    expect(wrapper.get('[data-test="map"]').element).toBe(before)
    vi.unstubAllGlobals()
  })

  describe('on a narrow screen', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      document.body.innerHTML = ''
    })

    function narrow() {
      vi.stubGlobal(
        'matchMedia',
        (query: string) =>
          ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
          }) as unknown as MediaQueryList,
      )
    }

    it('draws the map first with the count of layers, and keeps the layers in a sheet', async () => {
      narrow()
      const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: answer('b') })
      await flushPromises()
      expect(wrapper.find('[data-test="map"]').exists()).toBe(true)
      expect(wrapper.find('fieldset').exists()).toBe(false)
      expect(wrapper.text()).toContain('2 of 2 layers on')
      expect(
        wrapper.findComponent({ name: 'MapView' }).props('showLegend'),
      ).toBe(false)
      const open = wrapper
        .findAll('button')
        .find((button) => button.text() === 'Layers')!
      await open.trigger('click')
      await flushPromises()
      const sheet = document.body.querySelector('[role="dialog"]')!
      expect(sheet).not.toBeNull()
      expect(sheet.querySelectorAll('input[type="checkbox"]')).toHaveLength(2)
      expect(sheet.textContent).toContain('Show all')
      expect(sheet.textContent).toContain('Done')
    })
  })
})
