import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog, ok } from '../../../test/support.ts'
import DatasetMap from './DatasetMap.vue'

vi.mock('../map/map-view.ts', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    MapView: defineComponent({
      props: {
        layers: { type: Array, default: () => [] },
        visible: { type: Array, default: undefined },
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

const dataset = (ids: string[]) =>
  ({
    id: 'd',
    detail: { en: { title: 'D' } },
    distributions: ids.map(summary),
    preview: preview('all'),
  }) as never

type Answer = () => unknown

function mountMap(ids: string[], answers: Record<string, Answer>) {
  const client = fakeCatalog({
    '/v1/distributions/{id}': (init) =>
      answers[(init as { params: { path: { id: string } } }).params.path.id]!(),
  })
  const { plugins } = appPlugins(client)
  return mount(DatasetMap, {
    props: { dataset: dataset(ids), title: 'D' },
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
    expect(labels(wrapper)).toEqual([
      'Title aStatic',
      'bbNot on the mapOpen page',
    ])
    expect(wrapper.find('[data-test="map"]').exists()).toBe(true)
  })

  it('lists a distribution the map cannot draw, with a link to its page and the counts', async () => {
    const failing = () => ({
      error: { title: 'No', detail: 'no' },
      response: new Response(null, { status: 403 }),
    })
    const wrapper = mountMap(['a', 'b'], { a: answer('a'), b: failing })
    await flushPromises()
    const listed = wrapper.findAll('fieldset li')[1]!
    expect(listed.find('input').exists()).toBe(false)
    expect(listed.find('a').attributes('href')).toBe('/distributions/b')
    expect(wrapper.text()).toContain('2 distributions · 1 on the map')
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
})
