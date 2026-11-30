import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import PreviewMap from './PreviewMap.vue'
import { liveSpec, tileLayers } from './preview-layers.ts'

const map = {
  zoom: 3,
  fitBounds: vi.fn(),
  getZoom() {
    return this.zoom
  },
  setZoom: vi.fn(),
  on: vi.fn(),
}

vi.mock('./map-view.ts', async () => {
  const { defineComponent, h, onMounted } = await import('vue')
  return {
    MapView: defineComponent({
      name: 'MapView',
      props: {
        layers: { type: Array, default: () => [] },
        center: { type: Array, default: undefined },
        zoom: { type: Number, default: undefined },
        visible: { type: Array, default: undefined },
        selected: { type: String, default: undefined },
        labels: { type: Object, default: () => ({}) },
        locale: { type: String, default: undefined },
      },
      emits: ['ready', 'state', 'error', 'update:visible', 'update:selected'],
      setup(_props, { emit, expose }) {
        onMounted(() => emit('ready', map))
        expose({ flyTo: vi.fn() })
        return () => h('div', { 'data-test': 'map' })
      },
    }),
  }
})

const layer = (id: string, minzoom = 8): MapLayerSpec =>
  tileLayers(
    {
      id,
      title: id,
      preview: {
        tiles: `https://t/${id}`,
        layers: ['l'],
        minzoom,
        maxzoom: 18,
      },
    },
    0,
    `/distributions/${id}`,
    { routes: 'Routes', stops: 'Stops' },
  )[0]!

function mountMap(
  props: {
    layers: MapLayerSpec[]
    bbox?: number[]
    initial?: { center?: [number, number]; zoom?: number }
  },
  language: 'en' | 'it' | 'de' = 'en',
) {
  const { plugins } = appPlugins(fakeCatalog({}), language)
  return mount(PreviewMap, {
    props: { label: 'Map', bbox: undefined, ...props } as never,
    global: { plugins },
  })
}

describe('PreviewMap', () => {
  it('fits the extent when the map is ready, no deeper than the tiles go', async () => {
    map.fitBounds.mockClear()
    mountMap({ layers: [layer('a')], bbox: [11, 46, 12, 47] })
    await flushPromises()
    expect(map.fitBounds).toHaveBeenCalledWith(
      [
        [11, 46],
        [12, 47],
      ],
      { padding: 40, maxZoom: 15, duration: 0 },
    )
  })

  it('raises the view to the lowest zoom with tiles when the extent fits below it', async () => {
    map.zoom = 2
    map.setZoom.mockClear()
    mountMap({ layers: [layer('a', 8)], bbox: [0, 44, 12, 48] })
    await flushPromises()
    expect(map.setZoom).toHaveBeenCalledWith(8)
  })

  it('does not zoom further when the fit is close enough', async () => {
    map.zoom = 12
    map.setZoom.mockClear()
    mountMap({ layers: [layer('a', 8)], bbox: [11, 46, 12, 47] })
    await flushPromises()
    expect(map.setZoom).not.toHaveBeenCalled()
  })

  it('frames a map of vehicles only, whose layers have no tiles to set a lowest zoom', async () => {
    map.zoom = 2
    map.fitBounds.mockClear()
    map.setZoom.mockClear()
    const vehicles = liveSpec(
      {
        id: 'd.vp',
        datasetId: 'd',
        standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
        mediaType: 'application/json',
        nature: 'realtime',
        accessURL: 'https://feeds.example/vp',
      },
      'Vehicles',
      { color: 'map-kind-1' },
      '/distributions/d.vp',
    )!
    mountMap({ layers: [vehicles.spec], bbox: [11, 46, 11.5, 46.5] })
    await flushPromises()
    expect(map.fitBounds).toHaveBeenCalledTimes(1)
    expect(map.setZoom).not.toHaveBeenCalled()
  })

  it('leaves the view alone without an extent', async () => {
    map.fitBounds.mockClear()
    mountMap({ layers: [layer('a')] })
    await flushPromises()
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  it('starts at the view of the URL and does not fit the extent over it', async () => {
    map.fitBounds.mockClear()
    const wrapper = mountMap({
      layers: [layer('a')],
      bbox: [11, 46, 12, 47],
      initial: { center: [11.35, 46.5], zoom: 13 },
    })
    await flushPromises()
    expect(map.fitBounds).not.toHaveBeenCalled()
    const view = wrapper.getComponent({ name: 'MapView' })
    expect(view.props('center')).toEqual([11.35, 46.5])
    expect(view.props('zoom')).toBe(13)
  })

  it('hands the layers on and the selected record to the map, and takes them back', async () => {
    const wrapper = mountMap({ layers: [layer('a'), layer('b')] })
    await wrapper.setProps({ visible: ['a'], selected: 'a:7' } as never)
    const view = wrapper.getComponent({ name: 'MapView' })
    expect(view.props('visible')).toEqual(['a'])
    expect(view.props('selected')).toBe('a:7')
    view.vm.$emit('update:visible', ['b'])
    view.vm.$emit('update:selected', undefined)
    await flushPromises()
    expect(wrapper.emitted('update:visible')).toEqual([[['b']]])
    expect(wrapper.emitted('update:selected')).toEqual([[undefined]])
  })

  it('passes the errors of the map on, so the page can tell a record not found', async () => {
    const wrapper = mountMap({ layers: [layer('a')] })
    const error = { code: 'selection-not-found', message: 'no' }
    wrapper.getComponent({ name: 'MapView' }).vm.$emit('error', error)
    expect(wrapper.emitted('error')).toEqual([[error]])
  })

  it.each([
    ['en', 'Zoom in to see {layers}', '{shown} of {total} places in view'],
    [
      'it',
      'Ingrandisci per vedere {layers}',
      '{shown} di {total} luoghi in vista',
    ],
    [
      'de',
      'Zoomen Sie hinein, um {layers} zu sehen',
      '{shown} von {total} Orten sichtbar',
    ],
  ] as const)(
    'hands the map its messages with the placeholders unfilled in %s',
    (language, zoomTo, inView) => {
      const wrapper = mountMap({ layers: [layer('a')] }, language)
      const labels = wrapper
        .getComponent({ name: 'MapView' })
        .props('labels') as Record<string, string>
      expect(labels.zoomToLayers).toBe(zoomTo)
      expect(labels.moreLayers).toMatch(/\{count\}/)
      expect(wrapper.getComponent({ name: 'MapView' }).props('locale')).toBe(
        language,
      )
      expect(labels.inView).toBe(inView)
      expect(labels.showPlaces).toMatch(/\{count\}/)
      expect(labels.zoomed).toMatch(/\{count\}/)
      expect(labels.cluster).toMatch(/\{count\}/)
    },
  )
})
