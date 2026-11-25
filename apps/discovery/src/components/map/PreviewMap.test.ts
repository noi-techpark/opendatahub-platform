import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import PreviewMap, { type MapSource } from './PreviewMap.vue'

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
      props: {
        tiles: { type: Array, default: () => [] },
        kinds: { type: Object, default: () => ({}) },
      },
      emits: ['ready'],
      setup(_props, { emit }) {
        onMounted(() => emit('ready', map))
        return () => h('div', { 'data-test': 'map' })
      },
    }),
  }
})

const source = (id: string, minzoom = 8): MapSource => ({
  id,
  title: id,
  color: 'map-kind-1',
  preview: { tiles: `https://t/${id}`, layers: ['l'], minzoom, maxzoom: 18 },
  href: `/distributions/${id}`,
})

function mountMap(props: { sources: MapSource[]; bbox?: number[] }) {
  const { plugins } = appPlugins(fakeCatalog({}))
  return mount(PreviewMap, {
    props: { label: 'Map', bbox: undefined, ...props } as never,
    global: { plugins },
  })
}

describe('PreviewMap', () => {
  it('fits the extent when the map is ready, no deeper than the tiles go', async () => {
    map.fitBounds.mockClear()
    mountMap({ sources: [source('a')], bbox: [11, 46, 12, 47] })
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
    mountMap({ sources: [source('a', 8)], bbox: [0, 44, 12, 48] })
    await flushPromises()
    expect(map.setZoom).toHaveBeenCalledWith(8)
  })

  it('does not zoom further when the fit is close enough', async () => {
    map.zoom = 12
    map.setZoom.mockClear()
    mountMap({ sources: [source('a', 8)], bbox: [11, 46, 12, 47] })
    await flushPromises()
    expect(map.setZoom).not.toHaveBeenCalled()
  })

  it('leaves the view alone without an extent', async () => {
    map.fitBounds.mockClear()
    mountMap({ sources: [source('a')] })
    await flushPromises()
    expect(map.fitBounds).not.toHaveBeenCalled()
  })

  it('asks for a closer look while the view is above the lowest zoom with tiles', async () => {
    map.zoom = 3
    const wrapper = mountMap({ sources: [source('a', 8), source('b', 5)] })
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe(
      'Zoom in to see the data.',
    )
  })

  it('says so when no source is on', async () => {
    const wrapper = mountMap({ sources: [] })
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toContain(
      'Turn on a distribution',
    )
  })

  it('has no note when the view is close enough', async () => {
    map.zoom = 9
    const wrapper = mountMap({ sources: [source('a', 8)] })
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('')
  })
})
